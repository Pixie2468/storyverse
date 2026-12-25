"""Business logic for Script Studio outlines, multi-call scene-by-scene drafting, SSE, and continuity."""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from storyverse.core.exceptions import (
    DomainValidationError,
    InvalidStateTransitionError,
    NotFoundError,
)
from storyverse.db.session import AsyncSessionLocal
from storyverse.integrations.llm.base import LLMProvider
from storyverse.modules.jobs import service as jobs_service
from storyverse.modules.jobs.models import JobStatus, JobType
from storyverse.modules.scripts.continuity import (
    build_continuity_context,
    build_validation_snapshot,
    format_scenes_as_script_text,
)
from storyverse.modules.scripts.models import Episode, EpisodeStatus
from storyverse.modules.scripts.pacing import (
    EpisodePacingPlan,
    count_dialogue_words,
    count_total_words,
    estimate_scene_duration_seconds,
    plan_episode_pacing,
    scene_needs_expansion,
)
from storyverse.modules.scripts.prompts import (
    build_continuity_validation_messages,
    build_episode_beat_sheet_messages,
    build_episode_finalize_messages,
    build_outline_generation_messages,
    build_scene_expansion_messages,
    build_single_scene_messages,
)
from storyverse.modules.scripts.schemas import (
    AllEpisodesGenerateRequest,
    CharacterArc,
    ContinuityCheckResult,
    ContinuityValidateResponse,
    EpisodeGenerationResponse,
    EpisodePlan,
    EpisodeResponse,
    EpisodeScriptGenerateRequest,
    EpisodeUpdateRequest,
    GeneratedEpisodeBeatSheet,
    GeneratedEpisodeFinalize,
    GeneratedOutline,
    GeneratedSingleScene,
    OutlineResponse,
    OutlineUpdateRequest,
    SceneBeat,
    ScriptScene,
)
from storyverse.modules.stories import service as stories_service
from storyverse.modules.stories.models import Story, StoryStatus

logger = logging.getLogger(__name__)

SessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]


def _serialize_outline_response(
    story: Story,
    *,
    job_id: uuid.UUID | None = None,
) -> OutlineResponse:
    return OutlineResponse(
        story_id=story.id,
        job_id=job_id,
        status=story.status,
        synopsis=story.synopsis,
        main_plots=story.main_plots,
        sub_plots=story.sub_plots,
        character_arcs=(
            [CharacterArc.model_validate(item) for item in story.character_arcs]
            if story.character_arcs is not None
            else None
        ),
        episode_plans=(
            [EpisodePlan.model_validate(item) for item in story.episode_plans]
            if story.episode_plans is not None
            else None
        ),
        outline_approved_at=story.outline_approved_at,
    )


def _find_episode_plan(story: Story, episode_number: int) -> dict[str, Any] | None:
    if not story.episode_plans:
        return None
    for plan in story.episode_plans:
        if plan.get("episode_number") == episode_number:
            return plan
    return None


def _normalize_episode_plans(
    plans: list[EpisodePlan],
    episode_count: int,
) -> list[dict[str, Any]]:
    by_num = {p.episode_number: p for p in plans}
    normalized: list[dict[str, Any]] = []
    for idx in range(1, episode_count + 1):
        plan = by_num.get(idx)
        if plan is not None:
            normalized.append(plan.model_dump(mode="json"))
        else:
            normalized.append(
                {
                    "episode_number": idx,
                    "title": f"Episode {idx:02d}",
                    "summary": "",
                    "cliffhanger_or_ending": "",
                }
            )
    return normalized


def _normalize_scene_beats(
    raw_beats: list[SceneBeat],
    pacing: EpisodePacingPlan,
    episode_plan: dict[str, Any] | None,
) -> list[SceneBeat]:
    """Ensure the beat list matches the planned scene count and exact duration budgets."""
    fallback_summary = (
        str(episode_plan.get("summary") or "Advance the episode's central conflict.")
        if episode_plan
        else "Advance the episode's central conflict with escalating stakes."
    )
    normalized: list[SceneBeat] = []
    for idx, budget in enumerate(pacing.scenes):
        if idx < len(raw_beats):
            beat = raw_beats[idx]
            normalized.append(
                beat.model_copy(
                    update={
                        "scene_number": budget.scene_number,
                        "target_duration_seconds": budget.target_duration_seconds,
                    }
                )
            )
        else:
            normalized.append(
                SceneBeat(
                    scene_number=budget.scene_number,
                    title=f"Scene {budget.scene_number:02d}",
                    slugline="INT. STORY LOCATION — CONTINUOUS",
                    target_duration_seconds=budget.target_duration_seconds,
                    beat_summary=fallback_summary,
                    characters_present=[],
                    opening_connection="Continues directly from the previous scene's final beat.",
                    ending_hook="Pushes tension cleanly into the next beat.",
                )
            )
    return normalized


async def _sync_episode_placeholders(
    db: AsyncSession,
    story: Story,
    plans: list[dict[str, Any]],
) -> None:
    """Create or refresh draft episode rows to match the story's episode count and plan."""
    stmt = select(Episode).where(Episode.story_id == story.id)
    existing_by_num = {
        ep.episode_number: ep for ep in (await db.execute(stmt)).scalars().all()
    }
    plans_by_num = {p["episode_number"]: p for p in plans}

    for num in range(1, story.episode_count + 1):
        plan = plans_by_num.get(num)
        ep = existing_by_num.get(num)
        if ep is None:
            db.add(
                Episode(
                    story_id=story.id,
                    episode_number=num,
                    title=plan["title"] if plan else f"Episode {num:02d}",
                    target_duration_seconds=story.target_duration_seconds,
                    status=EpisodeStatus.DRAFT,
                )
            )
        elif ep.status == EpisodeStatus.DRAFT:
            if plan and plan.get("title"):
                ep.title = plan["title"]
            ep.target_duration_seconds = story.target_duration_seconds

    await db.flush()


async def list_episodes(db: AsyncSession, story_id: uuid.UUID) -> list[Episode]:
    """Return all episodes for a story ordered by episode_number."""
    await stories_service.get_story(db, story_id)
    stmt = (
        select(Episode)
        .where(Episode.story_id == story_id)
        .order_by(Episode.episode_number.asc())
    )
    return list((await db.execute(stmt)).scalars().all())


async def get_episode(
    db: AsyncSession,
    story_id: uuid.UUID,
    episode_number: int,
) -> Episode:
    """Fetch a single episode by story ID and episode number."""
    await stories_service.get_story(db, story_id)
    stmt = select(Episode).where(
        Episode.story_id == story_id,
        Episode.episode_number == episode_number,
    )
    episode = (await db.execute(stmt)).scalar_one_or_none()
    if episode is None:
        raise NotFoundError(
            f"Episode {episode_number} not found for story '{story_id}'."
        )
    return episode


async def generate_outline(
    db: AsyncSession,
    llm: LLMProvider,
    story_id: uuid.UUID,
    *,
    instructions: str | None = None,
) -> OutlineResponse:
    """Generate a structured outline (synopsis, plots, arcs, episode plan) for a story."""
    story = await stories_service.get_story(db, story_id)
    if not (story.enhanced_prompt or story.user_prompt or story.seed_keyword):
        raise DomainValidationError(
            "Story needs a prompt or seed keyword before generating an outline."
        )

    job = await jobs_service.create_running_job(
        db,
        job_type=JobType.OUTLINE_GENERATION,
        provider=llm.provider_name,
        story_id=story.id,
        payload={"instructions": instructions} if instructions else None,
    )
    try:
        messages = build_outline_generation_messages(
            story=story,
            extra_instructions=instructions,
        )
        generated = await llm.generate_structured(
            messages,
            response_model=GeneratedOutline,
        )
    except Exception as exc:
        await jobs_service.fail_job(db, job, error_message=str(exc))
        await db.commit()
        raise

    normalized_plans = _normalize_episode_plans(generated.episode_plans, story.episode_count)
    story.synopsis = generated.synopsis
    story.main_plots = generated.main_plots
    story.sub_plots = generated.sub_plots
    story.character_arcs = [arc.model_dump(mode="json") for arc in generated.character_arcs]
    story.episode_plans = normalized_plans
    story.outline_approved_at = None
    story.status = StoryStatus.OUTLINE_PENDING_APPROVAL

    await _sync_episode_placeholders(db, story, normalized_plans)
    await jobs_service.complete_job(db, job, result=generated.model_dump(mode="json"))
    await db.flush()
    return _serialize_outline_response(story, job_id=job.id)


async def update_outline(
    db: AsyncSession,
    story_id: uuid.UUID,
    payload: OutlineUpdateRequest,
) -> OutlineResponse:
    """Edit outline fields; resets outline approval so edits require re-approval."""
    story = await stories_service.get_story(db, story_id)
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return _serialize_outline_response(story)

    if "synopsis" in updates:
        story.synopsis = updates["synopsis"]
    if "main_plots" in updates:
        story.main_plots = updates["main_plots"]
    if "sub_plots" in updates:
        story.sub_plots = updates["sub_plots"]
    if "character_arcs" in updates and updates["character_arcs"] is not None:
        story.character_arcs = [
            arc.model_dump(mode="json") for arc in (payload.character_arcs or [])
        ]
    if "episode_plans" in updates and payload.episode_plans is not None:
        normalized_plans = _normalize_episode_plans(
            payload.episode_plans, story.episode_count
        )
        story.episode_plans = normalized_plans
        await _sync_episode_placeholders(db, story, normalized_plans)

    story.outline_approved_at = None
    story.status = StoryStatus.OUTLINE_PENDING_APPROVAL
    await db.flush()
    return _serialize_outline_response(story)


async def approve_outline(
    db: AsyncSession,
    story_id: uuid.UUID,
    *,
    approved: bool = True,
) -> OutlineResponse:
    """Approve or reopen a story's outline before script generation."""
    story = await stories_service.get_story(db, story_id)
    if approved:
        if not (story.synopsis and story.main_plots):
            raise InvalidStateTransitionError(
                "Generate or provide a synopsis and main plots before approving the outline."
            )
        story.outline_approved_at = datetime.now(UTC)
        if story.status in {
            StoryStatus.DRAFT,
            StoryStatus.OUTLINE_PENDING_APPROVAL,
        }:
            story.status = StoryStatus.OUTLINE_APPROVED
    else:
        story.outline_approved_at = None
        story.status = StoryStatus.OUTLINE_PENDING_APPROVAL

    await db.flush()
    return _serialize_outline_response(story)


async def prepare_episode_generation(
    db: AsyncSession,
    story_id: uuid.UUID,
    episode_number: int,
) -> tuple[Story, Episode, Episode | None]:
    """Validate preconditions before starting episode draft generation or SSE stream."""
    story = await stories_service.get_story(db, story_id)
    if episode_number < 1 or episode_number > story.episode_count:
        raise DomainValidationError(
            f"Episode number must be between 1 and {story.episode_count}."
        )
    if story.outline_approved_at is None or not story.synopsis:
        raise InvalidStateTransitionError(
            "Approve the story outline before generating episode script drafts."
        )

    previous_episode: Episode | None = None
    if episode_number > 1:
        previous_episode = await get_episode(db, story_id, episode_number - 1)
        if not previous_episode.script_scenes and not previous_episode.continuity_state:
            raise InvalidStateTransitionError(
                f"Generate Episode {episode_number - 1} draft before generating "
                f"Episode {episode_number} so episodic continuity is preserved."
            )

    stmt = select(Episode).where(
        Episode.story_id == story.id,
        Episode.episode_number == episode_number,
    )
    episode = (await db.execute(stmt)).scalar_one_or_none()
    episode_plan = _find_episode_plan(story, episode_number)
    if episode is None:
        episode = Episode(
            story_id=story.id,
            episode_number=episode_number,
            title=episode_plan["title"] if episode_plan else f"Episode {episode_number:02d}",
            target_duration_seconds=story.target_duration_seconds,
            status=EpisodeStatus.DRAFT,
        )
        db.add(episode)
        await db.flush()

    return story, episode, previous_episode


async def _run_episode_draft_pipeline(
    db: AsyncSession,
    llm: LLMProvider,
    *,
    story_id: uuid.UUID,
    episode_number: int,
    payload: EpisodeScriptGenerateRequest,
    commit_per_step: bool,
) -> AsyncIterator[tuple[str, dict[str, Any]]]:
    """Multi-call generator: beat sheet -> scene 1..N (with expansion guard) -> continuity finalize."""
    story, episode, previous_episode = await prepare_episode_generation(
        db, story_id, episode_number
    )
    target_duration_seconds = episode.target_duration_seconds or story.target_duration_seconds
    pacing = plan_episode_pacing(target_duration_seconds)
    episode_plan = _find_episode_plan(story, episode_number)
    # Strictly sanitized: follow_cta is NEVER read here.
    continuity_context = build_continuity_context(previous_episode)

    job = await jobs_service.create_running_job(
        db,
        job_type=JobType.SCRIPT_GENERATION,
        provider=llm.provider_name,
        story_id=story.id,
        episode_id=episode.id,
        payload={
            "episode_number": episode_number,
            "target_duration_seconds": target_duration_seconds,
            "planned_scene_count": pacing.scene_count,
            "target_dialogue_words": pacing.total_target_dialogue_words,
            "include_follow_cta_suggestion": payload.include_follow_cta_suggestion,
            "instructions": payload.instructions,
        },
    )
    if commit_per_step:
        await db.commit()

    yield (
        "started",
        {
            "job_id": str(job.id),
            "story_id": str(story.id),
            "episode_id": str(episode.id),
            "episode_number": episode_number,
            "target_duration_seconds": pacing.target_duration_seconds,
            "planned_scene_count": pacing.scene_count,
            "target_dialogue_words": pacing.total_target_dialogue_words,
        },
    )

    try:
        # Phase 1: Scene-by-scene beat sheet.
        yield (
            "status",
            {
                "phase": "planning",
                "message": (
                    f"Planning {pacing.scene_count} scenes for "
                    f"{round(pacing.target_duration_seconds / 60, 1)} min target..."
                ),
            },
        )
        beat_messages = build_episode_beat_sheet_messages(
            story=story,
            episode_number=episode_number,
            episode_plan=episode_plan,
            pacing=pacing,
            continuity_context=continuity_context,
            extra_instructions=payload.instructions,
        )
        beat_sheet = await llm.generate_structured(
            beat_messages,
            response_model=GeneratedEpisodeBeatSheet,
        )
        beats = _normalize_scene_beats(beat_sheet.beats, pacing, episode_plan)
        episode_title = beat_sheet.title.strip() or episode.title or f"Episode {episode_number:02d}"

        episode.title = episode_title
        episode.script_scenes = []
        episode.script_text = ""
        episode.script_approved_at = None
        episode.status = EpisodeStatus.DRAFT
        job.progress_pct = 12
        await db.flush()
        if commit_per_step:
            await db.commit()

        yield (
            "plan",
            {
                "episode_title": episode_title,
                "total_scenes": len(beats),
                "target_duration_seconds": pacing.target_duration_seconds,
                "beats": [beat.model_dump(mode="json") for beat in beats],
            },
        )

        # Phase 2: One LLM call per scene (with auto-expansion guard if under-length).
        generated_scenes: list[ScriptScene] = []
        scene_summaries: list[str] = []
        accumulated_seconds = 0
        accumulated_words = 0
        accumulated_dialogue_words = 0

        for idx, (beat, budget) in enumerate(zip(beats, pacing.scenes, strict=True)):
            scene_num = idx + 1
            yield (
                "status",
                {
                    "phase": "writing_scene",
                    "scene_number": scene_num,
                    "total_scenes": len(beats),
                    "message": f"Writing scene {scene_num} of {len(beats)}: {beat.title}...",
                },
            )

            scene_messages = build_single_scene_messages(
                story=story,
                episode_number=episode_number,
                episode_title=episode_title,
                episode_plan=episode_plan,
                all_beats=beats,
                current_beat=beat,
                budget=budget,
                continuity_context=continuity_context,
                previous_scene=generated_scenes[-1] if generated_scenes else None,
                previous_scene_end_summary=scene_summaries[-1] if scene_summaries else None,
                extra_instructions=payload.instructions,
            )
            single_result = await llm.generate_structured(
                scene_messages,
                response_model=GeneratedSingleScene,
            )
            scene = single_result.scene.model_copy(update={"scene_number": scene_num})
            scene_end_summary = single_result.scene_end_summary

            # Enforce pacing budget with one targeted expansion call if too short.
            if scene_needs_expansion(scene, budget):
                yield (
                    "status",
                    {
                        "phase": "expanding_scene",
                        "scene_number": scene_num,
                        "total_scenes": len(beats),
                        "message": (
                            f"Expanding scene {scene_num} of {len(beats)} "
                            f"to match {budget.target_duration_seconds}s pacing..."
                        ),
                    },
                )
                try:
                    expand_messages = build_scene_expansion_messages(
                        story=story,
                        episode_title=episode_title,
                        beat=beat,
                        budget=budget,
                        draft_scene=scene,
                    )
                    expanded_result = await llm.generate_structured(
                        expand_messages,
                        response_model=GeneratedSingleScene,
                    )
                    expanded_scene = expanded_result.scene.model_copy(
                        update={"scene_number": scene_num}
                    )
                    if estimate_scene_duration_seconds(
                        expanded_scene
                    ) > estimate_scene_duration_seconds(scene):
                        scene = expanded_scene
                        scene_end_summary = expanded_result.scene_end_summary
                except Exception as expand_exc:
                    logger.warning(
                        "Scene %d expansion skipped due to error: %s",
                        scene_num,
                        expand_exc,
                    )

            real_duration = estimate_scene_duration_seconds(scene)
            scene = scene.model_copy(update={"estimated_duration_seconds": real_duration})
            scene_dl_words = count_dialogue_words(scene)
            scene_total_words = count_total_words(scene)

            generated_scenes.append(scene)
            scene_summaries.append(scene_end_summary)
            accumulated_seconds += real_duration
            accumulated_words += scene_total_words
            accumulated_dialogue_words += scene_dl_words

            # Persist progressively so completed scenes survive disconnects.
            episode.script_scenes = [s.model_dump(mode="json") for s in generated_scenes]
            episode.script_text = format_scenes_as_script_text(generated_scenes)
            job.progress_pct = min(90, 12 + round((scene_num / len(beats)) * 78))
            await db.flush()
            if commit_per_step:
                await db.commit()

            yield (
                "scene",
                {
                    "scene": scene.model_dump(mode="json"),
                    "scene_number": scene_num,
                    "total_scenes": len(beats),
                    "scene_duration_seconds": real_duration,
                    "scene_dialogue_words": scene_dl_words,
                    "scene_total_words": scene_total_words,
                    "accumulated_duration_seconds": accumulated_seconds,
                    "target_duration_seconds": pacing.target_duration_seconds,
                    "accumulated_words": accumulated_words,
                    "accumulated_dialogue_words": accumulated_dialogue_words,
                },
            )

        # Phase 3: Extract continuity ledger & check opening continuity.
        yield (
            "status",
            {
                "phase": "finalizing",
                "message": "Extracting continuity ledger & validating flow...",
            },
        )
        finalize_messages = build_episode_finalize_messages(
            story=story,
            episode_number=episode_number,
            episode_title=episode_title,
            scenes=generated_scenes,
            scene_summaries=scene_summaries,
            continuity_context=continuity_context,
            include_follow_cta_suggestion=payload.include_follow_cta_suggestion,
        )
        finalized = await llm.generate_structured(
            finalize_messages,
            response_model=GeneratedEpisodeFinalize,
            temperature=0.3,
        )

        episode.title = episode_title
        episode.script_scenes = [s.model_dump(mode="json") for s in generated_scenes]
        episode.script_text = format_scenes_as_script_text(generated_scenes)
        episode.continuity_state = finalized.continuity_state.model_dump(mode="json")
        episode.continuity_valid = finalized.continuity_check.valid
        episode.continuity_notes = finalized.continuity_check.notes
        episode.status = EpisodeStatus.SCRIPT_GENERATED
        episode.script_approved_at = None

        if (
            payload.include_follow_cta_suggestion
            and finalized.suggested_follow_cta
            and not episode.follow_cta
        ):
            episode.follow_cta = finalized.suggested_follow_cta.strip()

        story.status = StoryStatus.SCRIPT_PENDING_APPROVAL
        await jobs_service.complete_job(
            db,
            job,
            result={
                "episode_number": episode_number,
                "scene_count": len(generated_scenes),
                "actual_duration_seconds": accumulated_seconds,
                "target_duration_seconds": pacing.target_duration_seconds,
                "total_words": accumulated_words,
                "dialogue_words": accumulated_dialogue_words,
                "continuity_valid": finalized.continuity_check.valid,
            },
        )
        await db.flush()
        await db.refresh(episode)
        if commit_per_step:
            await db.commit()

        yield (
            "complete",
            {
                "job_id": str(job.id),
                "episode": EpisodeResponse.model_validate(episode).model_dump(mode="json"),
                "total_scenes": len(generated_scenes),
                "actual_duration_seconds": accumulated_seconds,
                "target_duration_seconds": pacing.target_duration_seconds,
                "total_words": accumulated_words,
                "dialogue_words": accumulated_dialogue_words,
                "continuity_issues": finalized.continuity_check.issues,
            },
        )
    except asyncio.CancelledError:
        job.status = JobStatus.CANCELLED
        job.error_message = "Stream cancelled by client."
        job.completed_at = datetime.now(UTC)
        await db.commit()
        raise
    except Exception as exc:
        await jobs_service.fail_job(db, job, error_message=str(exc))
        await db.commit()
        raise


async def stream_episode_draft_events(
    llm: LLMProvider,
    *,
    story_id: uuid.UUID,
    episode_number: int,
    payload: EpisodeScriptGenerateRequest,
    session_factory: SessionFactory | None = None,
) -> AsyncIterator[tuple[str, dict[str, Any]]]:
    """Own a dedicated DB session for the lifetime of an SSE episode generation stream."""
    factory = session_factory or AsyncSessionLocal
    async with factory() as session:
        try:
            async for event_name, data in _run_episode_draft_pipeline(
                session,
                llm,
                story_id=story_id,
                episode_number=episode_number,
                payload=payload,
                commit_per_step=True,
            ):
                yield event_name, data
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception(
                "SSE episode generation failed for story=%s ep=%d",
                story_id,
                episode_number,
            )
            yield (
                "error",
                {
                    "code": getattr(exc, "error_code", "generation_failed"),
                    "message": getattr(exc, "message", str(exc)),
                },
            )


async def generate_episode_draft(
    db: AsyncSession,
    llm: LLMProvider,
    story_id: uuid.UUID,
    episode_number: int,
    payload: EpisodeScriptGenerateRequest,
) -> EpisodeGenerationResponse:
    """Non-streaming episode draft endpoint powered by the same multi-call scene pipeline."""
    complete_data: dict[str, Any] | None = None
    async for event_name, data in _run_episode_draft_pipeline(
        db,
        llm,
        story_id=story_id,
        episode_number=episode_number,
        payload=payload,
        commit_per_step=False,
    ):
        if event_name == "complete":
            complete_data = data

    assert complete_data is not None
    return EpisodeGenerationResponse(
        job_id=uuid.UUID(complete_data["job_id"]),
        episode=EpisodeResponse.model_validate(complete_data["episode"]),
        continuity_issues=list(complete_data.get("continuity_issues", [])),
    )


async def generate_all_episode_drafts(
    db: AsyncSession,
    llm: LLMProvider,
    story_id: uuid.UUID,
    payload: AllEpisodesGenerateRequest,
) -> list[EpisodeGenerationResponse]:
    """Generate draft scripts sequentially for all episodes to preserve continuity."""
    story = await stories_service.get_story(db, story_id)
    if story.outline_approved_at is None or not story.synopsis:
        raise InvalidStateTransitionError(
            "Approve the story outline before generating episode script drafts."
        )

    existing_episodes = {
        ep.episode_number: ep for ep in await list_episodes(db, story_id)
    }
    results: list[EpisodeGenerationResponse] = []
    single_payload = EpisodeScriptGenerateRequest(
        instructions=payload.instructions,
        include_follow_cta_suggestion=payload.include_follow_cta_suggestion,
    )

    for ep_num in range(1, story.episode_count + 1):
        existing = existing_episodes.get(ep_num)
        if (
            not payload.overwrite
            and existing is not None
            and existing.script_scenes
            and existing.continuity_state
        ):
            continue
        res = await generate_episode_draft(db, llm, story_id, ep_num, single_payload)
        results.append(res)

    return results


async def update_episode(
    db: AsyncSession,
    story_id: uuid.UUID,
    episode_number: int,
    payload: EpisodeUpdateRequest,
) -> Episode:
    """Edit episode draft fields.

    Updating `follow_cta` alone never touches `script_text`, `continuity_state`,
    or `script_approved_at`.
    """
    episode = await get_episode(db, story_id, episode_number)
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return episode

    script_changed = False
    if "title" in updates and updates["title"] is not None:
        episode.title = updates["title"].strip()
    if "script_scenes" in updates and payload.script_scenes is not None:
        recalculated = [
            scene.model_copy(
                update={"estimated_duration_seconds": estimate_scene_duration_seconds(scene)}
            )
            for scene in payload.script_scenes
        ]
        episode.script_scenes = [scene.model_dump(mode="json") for scene in recalculated]
        episode.script_text = format_scenes_as_script_text(recalculated)
        script_changed = True
    if "follow_cta" in updates:
        raw_cta = updates["follow_cta"]
        episode.follow_cta = raw_cta.strip() if isinstance(raw_cta, str) and raw_cta.strip() else None

    if script_changed:
        episode.script_approved_at = None
        episode.status = EpisodeStatus.SCRIPT_GENERATED
        story = await stories_service.get_story(db, story_id)
        if story.status == StoryStatus.SCRIPT_APPROVED:
            story.status = StoryStatus.SCRIPT_PENDING_APPROVAL

    await db.flush()
    await db.refresh(episode)
    return episode


async def validate_episode_continuity(
    db: AsyncSession,
    llm: LLMProvider,
    story_id: uuid.UUID,
    episode_number: int,
) -> ContinuityValidateResponse:
    """Validate Episode N's opening continuity against Episode N-1 (excluding Follow CTA)."""
    story = await stories_service.get_story(db, story_id)
    episode = await get_episode(db, story_id, episode_number)
    if not episode.script_scenes:
        raise InvalidStateTransitionError(
            f"Episode {episode_number} has no script draft to validate."
        )

    job = await jobs_service.create_running_job(
        db,
        job_type=JobType.CONTINUITY_CHECK,
        provider=llm.provider_name,
        story_id=story.id,
        episode_id=episode.id,
        payload={"episode_number": episode_number},
    )

    if episode_number == 1:
        result = ContinuityCheckResult(
            valid=True,
            notes="Episode 1 is the opening episode; continuity baseline established.",
            issues=[],
        )
    else:
        previous_episode = await get_episode(db, story_id, episode_number - 1)
        if not previous_episode.script_scenes and not previous_episode.continuity_state:
            await jobs_service.fail_job(
                db,
                job,
                error_message=f"Episode {episode_number - 1} has no script or continuity state.",
            )
            await db.commit()
            raise InvalidStateTransitionError(
                f"Episode {episode_number - 1} must have a draft script before validating "
                f"Episode {episode_number} continuity."
            )
        snapshot = build_validation_snapshot(
            previous_episode=previous_episode,
            current_episode=episode,
        )
        try:
            messages = build_continuity_validation_messages(
                validation_snapshot=snapshot,
                language=story.language,
            )
            result = await llm.generate_structured(
                messages,
                response_model=ContinuityCheckResult,
                temperature=0.2,
            )
        except Exception as exc:
            await jobs_service.fail_job(db, job, error_message=str(exc))
            await db.commit()
            raise

    episode.continuity_valid = result.valid
    episode.continuity_notes = result.notes
    await jobs_service.complete_job(db, job, result=result.model_dump(mode="json"))
    await db.flush()

    return ContinuityValidateResponse(
        job_id=job.id,
        episode_id=episode.id,
        episode_number=episode_number,
        valid=result.valid,
        notes=result.notes,
        issues=result.issues,
    )


async def approve_episode_script(
    db: AsyncSession,
    story_id: uuid.UUID,
    episode_number: int,
    *,
    approved: bool = True,
) -> Episode:
    """Approve or reopen an episode script draft and roll up Story.status."""
    story = await stories_service.get_story(db, story_id)
    episode = await get_episode(db, story_id, episode_number)
    if approved:
        if not episode.script_scenes and not episode.script_text:
            raise InvalidStateTransitionError(
                f"Generate a draft script for Episode {episode_number} before approving it."
            )
        episode.status = EpisodeStatus.SCRIPT_APPROVED
        episode.script_approved_at = datetime.now(UTC)
    else:
        episode.script_approved_at = None
        episode.status = (
            EpisodeStatus.SCRIPT_GENERATED
            if (episode.script_scenes or episode.script_text)
            else EpisodeStatus.DRAFT
        )

    await db.flush()

    all_episodes = await list_episodes(db, story_id)
    all_approved = len(all_episodes) == story.episode_count and all(
        ep.status == EpisodeStatus.SCRIPT_APPROVED for ep in all_episodes
    )
    if all_approved:
        story.status = StoryStatus.SCRIPT_APPROVED
    elif any(ep.script_scenes or ep.script_text for ep in all_episodes):
        story.status = StoryStatus.SCRIPT_PENDING_APPROVAL

    await db.flush()
    await db.refresh(episode)
    return episode

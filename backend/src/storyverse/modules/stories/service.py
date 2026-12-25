"""Business logic for Story Creation and prompt enhancement."""

from __future__ import annotations

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from storyverse.core.exceptions import (
    DomainValidationError,
    InvalidStateTransitionError,
    NotFoundError,
)
from storyverse.integrations.llm.base import LLMProvider
from storyverse.modules.jobs import service as jobs_service
from storyverse.modules.jobs.models import JobType
from storyverse.modules.stories.models import Genre, Story, StoryFormat, StoryStatus
from storyverse.modules.stories.prompts import (
    build_idea_generation_messages,
    build_prompt_enhancement_messages,
)
from storyverse.modules.stories.schemas import (
    PRESET_DURATION_SECONDS,
    DurationPreset,
    GeneratedPromptEnhancement,
    GeneratedStoryIdea,
    PromptEnhanceRequest,
    PromptEnhanceResponse,
    StoryCreate,
    StoryIdeaRequest,
    StoryIdeaResponse,
    StoryUpdate,
    derive_story_title,
)

_BRIEF_EDITABLE_STATUSES = {
    StoryStatus.DRAFT,
    StoryStatus.OUTLINE_PENDING_APPROVAL,
    StoryStatus.OUTLINE_APPROVED,
}


async def generate_idea(
    db: AsyncSession,
    llm: LLMProvider,
    payload: StoryIdeaRequest,
) -> StoryIdeaResponse:
    """Generate a story premise from a keyword and log a generation job."""
    job = await jobs_service.create_running_job(
        db,
        job_type=JobType.IDEA_GENERATION,
        provider=llm.provider_name,
        payload=payload.model_dump(mode="json"),
    )
    try:
        messages = build_idea_generation_messages(
            keyword=payload.keyword,
            genre=payload.genre,
            story_format=payload.format,
            language=payload.language,
            episode_count=payload.episode_count,
        )
        generated = await llm.generate_structured(
            messages,
            response_model=GeneratedStoryIdea,
        )
    except Exception as exc:
        await jobs_service.fail_job(db, job, error_message=str(exc))
        await db.commit()
        raise

    await jobs_service.complete_job(db, job, result=generated.model_dump(mode="json"))
    return StoryIdeaResponse(
        job_id=job.id,
        genre=payload.genre,
        format=payload.format,
        language=payload.language,
        **generated.model_dump(),
    )


async def enhance_prompt(
    db: AsyncSession,
    llm: LLMProvider,
    payload: PromptEnhanceRequest,
    *,
    story: Story | None = None,
) -> PromptEnhanceResponse:
    """Enhance a rough user prompt, optionally persisting it onto an existing story."""
    job = await jobs_service.create_running_job(
        db,
        job_type=JobType.PROMPT_ENHANCEMENT,
        provider=llm.provider_name,
        story_id=story.id if story else None,
        payload=payload.model_dump(mode="json"),
    )
    try:
        messages = build_prompt_enhancement_messages(
            prompt=payload.prompt,
            genre=payload.genre,
            story_format=payload.format,
            language=payload.language,
            episode_count=payload.episode_count,
            target_duration_seconds=payload.target_duration_seconds,
        )
        generated = await llm.generate_structured(
            messages,
            response_model=GeneratedPromptEnhancement,
        )
    except Exception as exc:
        await jobs_service.fail_job(db, job, error_message=str(exc))
        await db.commit()
        raise

    if story is not None:
        story.enhanced_prompt = generated.enhanced_prompt
        if not story.user_prompt:
            story.user_prompt = payload.prompt
        await db.flush()

    await jobs_service.complete_job(db, job, result=generated.model_dump(mode="json"))
    return PromptEnhanceResponse(
        job_id=job.id,
        original_prompt=payload.prompt,
        story_id=story.id if story else None,
        **generated.model_dump(),
    )


async def enhance_story_prompt(
    db: AsyncSession,
    llm: LLMProvider,
    story_id: uuid.UUID,
    *,
    override_prompt: str | None = None,
) -> PromptEnhanceResponse:
    """Enhance and persist the prompt on an existing Story record."""
    story = await get_story(db, story_id)
    source_prompt = (override_prompt or story.user_prompt or story.seed_keyword or "").strip()
    if not source_prompt:
        raise DomainValidationError(
            "Story has no prompt or seed keyword to enhance. Provide 'prompt' in the request body."
        )

    payload = PromptEnhanceRequest(
        prompt=source_prompt,
        genre=story.genre,
        format=story.format,
        episode_count=story.episode_count,
        target_duration_seconds=story.target_duration_seconds,
        language=story.language,
    )
    return await enhance_prompt(db, llm, payload, story=story)


async def create_story(db: AsyncSession, payload: StoryCreate) -> Story:
    """Create a new story project in DRAFT status."""
    title = derive_story_title(
        explicit_title=payload.title,
        user_prompt=payload.user_prompt,
        enhanced_prompt=payload.enhanced_prompt,
        seed_keyword=payload.seed_keyword,
        genre=payload.genre,
    )
    assert payload.target_duration_seconds is not None
    story = Story(
        title=title,
        seed_keyword=payload.seed_keyword.strip() if payload.seed_keyword else None,
        user_prompt=payload.user_prompt.strip() if payload.user_prompt else None,
        enhanced_prompt=payload.enhanced_prompt.strip() if payload.enhanced_prompt else None,
        genre=payload.genre,
        format=payload.format,
        episode_count=payload.episode_count,
        duration_preset=payload.duration_preset.value if payload.duration_preset else None,
        target_duration_seconds=payload.target_duration_seconds,
        language=payload.language.strip(),
        status=StoryStatus.DRAFT,
    )
    db.add(story)
    await db.flush()
    return await get_story(db, story.id)


async def get_story(db: AsyncSession, story_id: uuid.UUID) -> Story:
    """Fetch a single story with episode summaries preloaded."""
    stmt = (
        select(Story)
        .options(selectinload(Story.episodes))
        .where(Story.id == story_id)
    )
    story = (await db.execute(stmt)).scalar_one_or_none()
    if story is None:
        raise NotFoundError(f"Story '{story_id}' not found.")
    return story


async def list_stories(
    db: AsyncSession,
    *,
    page: int = 1,
    page_size: int = 20,
    genre: Genre | None = None,
    status: StoryStatus | None = None,
    query: str | None = None,
) -> tuple[list[Story], int]:
    """Return a paginated list of stories matching optional filters."""
    filters = []
    if genre is not None:
        filters.append(Story.genre == genre)
    if status is not None:
        filters.append(Story.status == status)
    if query and query.strip():
        pattern = f"%{query.strip()}%"
        filters.append(
            or_(
                Story.title.ilike(pattern),
                Story.user_prompt.ilike(pattern),
                Story.seed_keyword.ilike(pattern),
            )
        )

    count_stmt = select(func.count(Story.id))
    items_stmt = (
        select(Story)
        .order_by(Story.updated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if filters:
        count_stmt = count_stmt.where(*filters)
        items_stmt = items_stmt.where(*filters)

    total = int((await db.execute(count_stmt)).scalar_one())
    rows = list((await db.execute(items_stmt)).scalars().all())
    return rows, total


async def update_story(
    db: AsyncSession,
    story_id: uuid.UUID,
    payload: StoryUpdate,
) -> Story:
    """Patch story brief fields while preserving format/episode invariants."""
    story = await get_story(db, story_id)
    if story.status not in _BRIEF_EDITABLE_STATUSES:
        raise InvalidStateTransitionError(
            f"Cannot edit story brief while status is '{story.status.value}'."
        )

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return story

    next_format = updates.get("format", story.format)
    next_count = updates.get("episode_count", story.episode_count)
    if next_format == StoryFormat.SINGLE and next_count != 1:
        raise DomainValidationError("Single stories must have episode_count set to 1.")
    if next_format == StoryFormat.EPISODIC and next_count < 2:
        raise DomainValidationError("Episodic stories must have at least 2 episodes.")

    if "duration_preset" in updates and "target_duration_seconds" not in updates:
        preset = updates["duration_preset"]
        if isinstance(preset, DurationPreset) and preset in PRESET_DURATION_SECONDS:
            updates["target_duration_seconds"] = PRESET_DURATION_SECONDS[preset]

    if "duration_preset" in updates and isinstance(updates["duration_preset"], DurationPreset):
        updates["duration_preset"] = updates["duration_preset"].value

    for field_name, value in updates.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(story, field_name, value)

    await db.flush()
    return await get_story(db, story.id)


async def delete_story(db: AsyncSession, story_id: uuid.UUID) -> None:
    """Delete a story and cascade its episodes and jobs."""
    story = await get_story(db, story_id)
    await db.delete(story)
    await db.flush()

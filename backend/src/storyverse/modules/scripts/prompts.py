"""Prompt templates for Script Studio outline, draft scripts, and continuity checks."""

from __future__ import annotations

import json
from typing import Any

from storyverse.integrations.llm.base import LLMMessage
from storyverse.modules.stories.models import Story

_WORDS_PER_MINUTE = 140


def _estimate_scene_guidance(target_duration_seconds: int) -> tuple[int, int]:
    """Return suggested (scene_count, approximate_word_budget) for an episode duration."""
    minutes = max(0.5, target_duration_seconds / 60)
    scene_count = max(2, min(12, round(minutes * 1.4)))
    word_budget = max(80, round(minutes * _WORDS_PER_MINUTE))
    return scene_count, word_budget


def build_outline_generation_messages(
    *,
    story: Story,
    extra_instructions: str | None = None,
) -> list[LLMMessage]:
    """Build LLM messages to generate a structured story outline and episode plan."""
    core_prompt = (story.enhanced_prompt or story.user_prompt or story.seed_keyword or "").strip()
    minutes = round(story.target_duration_seconds / 60, 1)
    system = (
        "You are a lead showrunner and story architect for StoryVerse. "
        "Design a cohesive, emotionally engaging story outline ready for episodic scriptwriting. "
        "Every episode plan must hand off cleanly to the next episode with clear cause-and-effect continuity. "
        "Write all creative text strictly in the requested language."
    )
    user_lines = [
        f"Title: {story.title}",
        f"Genre: {story.genre.value}",
        f"Format: {story.format.value}",
        f"Episode count: {story.episode_count}",
        f"Target duration per episode: {story.target_duration_seconds} seconds (~{minutes} mins)",
        f"Language: {story.language}",
        "",
        f"Story premise:\n{core_prompt}",
        "",
        f"Generate:\n"
        f"- synopsis: compelling narrative overview\n"
        f"- main_plots: primary dramatic arcs\n"
        f"- sub_plots: supporting narrative threads\n"
        f"- character_arcs: key characters with concise arc summaries\n"
        f"- episode_plans: EXACTLY {story.episode_count} ordered episode plan(s) numbered 1..{story.episode_count}.",
    ]
    if extra_instructions and extra_instructions.strip():
        user_lines.extend(["", f"Additional creator instructions:\n{extra_instructions.strip()}"])

    return [
        LLMMessage(role="system", content=system),
        LLMMessage(role="user", content="\n".join(user_lines)),
    ]


def build_episode_draft_messages(
    *,
    story: Story,
    episode_number: int,
    episode_plan: dict[str, Any] | None,
    continuity_context: str,
    include_follow_cta_suggestion: bool = False,
    extra_instructions: str | None = None,
) -> list[LLMMessage]:
    """Build LLM messages to draft a single episode script with continuity tracking.

    Note: `continuity_context` must come from `continuity.build_continuity_context()`
    so `follow_cta` is strictly excluded.
    """
    scene_count, word_budget = _estimate_scene_guidance(story.target_duration_seconds)
    outline_block = {
        "title": story.title,
        "genre": story.genre.value,
        "format": story.format.value,
        "language": story.language,
        "synopsis": story.synopsis,
        "main_plots": story.main_plots or [],
        "sub_plots": story.sub_plots or [],
        "character_arcs": story.character_arcs or [],
        "current_episode_plan": episode_plan,
    }
    cta_instruction = (
        "Set suggested_follow_cta to a short audience call-to-action string ONLY in that dedicated field. "
        "NEVER place any Follow/Subscribe CTA inside scenes, dialogue, action lines, or continuity_state."
        if include_follow_cta_suggestion
        else "Set suggested_follow_cta to null. NEVER place any Follow/Subscribe CTA anywhere in the output."
    )
    continuity_rule = (
        "Episode 1 establishes the opening world and ending continuity_state. "
        "Set continuity_check.valid=true with a concise note confirming the opening state."
        if episode_number == 1
        else "Scene 1 MUST resume directly and consistently from the previous episode's ending location, "
        "time, character states, open threads, and key props. Verify this explicitly in continuity_check."
    )

    system = (
        "You are a senior screenwriter for StoryVerse writing video-ready episode drafts. "
        "Write crisp, visual action lines and natural, character-specific dialogue sized accurately "
        "for the requested episode duration. Never include audience Follow/Subscribe CTAs inside story scenes "
        "or continuity state snapshots. Write all creative content strictly in the requested language."
    )
    user_lines = [
        f"Write Episode {episode_number} of {story.episode_count}.",
        f"Target duration: {story.target_duration_seconds} seconds "
        f"(aim for ~{scene_count} scenes and ~{word_budget} spoken words total).",
        f"Language: {story.language}",
        "",
        "Approved story outline:",
        json.dumps(outline_block, indent=2, ensure_ascii=False),
        "",
        continuity_context,
        "",
        f"Continuity requirement: {continuity_rule}",
        f"CTA isolation rule: {cta_instruction}",
        "Return structured scenes numbered sequentially starting at 1, whose estimated_duration_seconds "
        f"sum approximately to {story.target_duration_seconds} seconds, plus an accurate continuity_state "
        "snapshot reflecting the exact end of the final scene.",
    ]
    if extra_instructions and extra_instructions.strip():
        user_lines.extend(["", f"Additional creator instructions:\n{extra_instructions.strip()}"])

    return [
        LLMMessage(role="system", content=system),
        LLMMessage(role="user", content="\n".join(user_lines)),
    ]


def build_continuity_validation_messages(
    *,
    validation_snapshot: dict[str, Any],
    language: str,
) -> list[LLMMessage]:
    """Build LLM messages to audit continuity between Episode N-1 ending and Episode N opening."""
    system = (
        "You are a script supervisor verifying episodic continuity. "
        "Check whether the current episode's opening scene connects logically to the previous episode's "
        "ending location, time of day, character locations/emotional/physical states, key props, and open threads. "
        "Ignore any promotional Follow CTA (it is intentionally excluded). "
        "Be strict about real contradictions and concise in your notes."
    )
    user = (
        f"Story language: {language}\n\n"
        "Compare the previous episode ending against the current episode opening:\n"
        f"{json.dumps(validation_snapshot, indent=2, ensure_ascii=False)}\n\n"
        "Return valid=true if continuity holds smoothly, or valid=false with concrete issues."
    )
    return [LLMMessage(role="system", content=system), LLMMessage(role="user", content=user)]

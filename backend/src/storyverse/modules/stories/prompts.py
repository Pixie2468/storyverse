"""Prompt templates for Story Creation (idea generation and prompt enhancement)."""

from __future__ import annotations

from storyverse.integrations.llm.base import LLMMessage
from storyverse.modules.stories.models import Genre, StoryFormat


def build_idea_generation_messages(
    *,
    keyword: str,
    genre: Genre,
    story_format: StoryFormat,
    language: str,
    episode_count: int | None = None,
) -> list[LLMMessage]:
    """Build LLM messages to generate a fresh story idea from a seed keyword."""
    format_desc = (
        f"an episodic series ({episode_count} episodes)"
        if story_format == StoryFormat.EPISODIC and episode_count
        else "an episodic series"
        if story_format == StoryFormat.EPISODIC
        else "a single self-contained story"
    )
    system = (
        "You are a senior story development producer for StoryVerse, an AI video storytelling platform. "
        "Generate vivid, filmable, original story premises that translate naturally into short-form or "
        "episodic video scripts. Write all output strictly in the requested language."
    )
    user = (
        f"Seed keyword: {keyword}\n"
        f"Genre: {genre.value}\n"
        f"Format: {format_desc}\n"
        f"Language: {language}\n\n"
        "Create one compelling story concept built around the seed keyword. "
        "Include a crisp title, a 2-3 sentence story idea with a protagonist, inciting incident, "
        "and central conflict, a one-sentence logline, and an opening visual hook suitable for video."
    )
    return [LLMMessage(role="system", content=system), LLMMessage(role="user", content=user)]


def build_prompt_enhancement_messages(
    *,
    prompt: str,
    genre: Genre,
    story_format: StoryFormat,
    language: str,
    episode_count: int | None = None,
    target_duration_seconds: int | None = None,
) -> list[LLMMessage]:
    """Build LLM messages to enrich a user's rough story prompt."""
    format_desc = (
        f"episodic ({episode_count} episodes)"
        if story_format == StoryFormat.EPISODIC and episode_count
        else story_format.value
    )
    duration_line = (
        f"Target duration per episode: ~{max(1, round(target_duration_seconds / 60))} minute(s)\n"
        if target_duration_seconds
        else ""
    )
    system = (
        "You are an expert screenwriting coach and creative editor. "
        "Enhance the user's story prompt while faithfully preserving their core premise, tone, and intent. "
        "Strengthen character motivation, conflict, emotional stakes, and visual specificity without bloating "
        "it with generic clichés. Write all output strictly in the requested language."
    )
    user = (
        f"Original prompt:\n{prompt}\n\n"
        f"Genre: {genre.value}\n"
        f"Format: {format_desc}\n"
        f"{duration_line}"
        f"Language: {language}\n\n"
        "Return an enhanced, production-ready story prompt (3-5 focused sentences), "
        "a suggested title, and 2-4 concise bullet notes explaining what you strengthened."
    )
    return [LLMMessage(role="system", content=system), LLMMessage(role="user", content=user)]

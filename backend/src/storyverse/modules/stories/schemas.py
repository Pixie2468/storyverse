"""Pydantic schemas for Story Creation requests, responses, and LLM outputs."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from storyverse.modules.stories.models import Genre, StoryFormat, StoryStatus


class DurationPreset(StrEnum):
    ONE_TO_THREE = "1-3 mins"
    THREE_TO_FIVE = "3-5 mins"
    FIVE_TO_TEN = "5-10 mins"
    TEN_TO_TWELVE = "10-12 mins"
    CUSTOM = "custom"


PRESET_DURATION_SECONDS: dict[DurationPreset, int] = {
    DurationPreset.ONE_TO_THREE: 120,
    DurationPreset.THREE_TO_FIVE: 240,
    DurationPreset.FIVE_TO_TEN: 450,
    DurationPreset.TEN_TO_TWELVE: 660,
}

_PRESET_ALIASES: dict[str, DurationPreset] = {
    "1-3 min": DurationPreset.ONE_TO_THREE,
    "1-3 mins": DurationPreset.ONE_TO_THREE,
    "3-5 min": DurationPreset.THREE_TO_FIVE,
    "3-5 mins": DurationPreset.THREE_TO_FIVE,
    "5-10 min": DurationPreset.FIVE_TO_TEN,
    "5-10 mins": DurationPreset.FIVE_TO_TEN,
    "10-12 min": DurationPreset.TEN_TO_TWELVE,
    "10-12 mins": DurationPreset.TEN_TO_TWELVE,
    "custom": DurationPreset.CUSTOM,
}


def normalize_genre(value: Any) -> Any:
    if isinstance(value, str):
        return value.strip().lower().replace("-", "").replace(" ", "").replace("_", "")
    return value


def normalize_duration_preset(value: Any) -> Any:
    if isinstance(value, str):
        key = value.strip().lower()
        if key in _PRESET_ALIASES:
            return _PRESET_ALIASES[key]
    return value


def derive_story_title(
    *,
    explicit_title: str | None,
    user_prompt: str | None,
    enhanced_prompt: str | None,
    seed_keyword: str | None,
    genre: Genre,
) -> str:
    """Derive a clean title when the caller omits one."""
    if explicit_title and explicit_title.strip():
        return explicit_title.strip()[:200]

    source = (enhanced_prompt or user_prompt or seed_keyword or "").strip()
    cleaned = source.replace("\n", " ").rstrip(".!?")
    if not cleaned:
        return f"Untitled {genre.value.title()} Story"

    words = cleaned.split()
    snippet = " ".join(words[: min(6, len(words))])
    return (snippet[0].upper() + snippet[1:])[:200]


# ---------------------------------------------------------------------------
# LLM structured outputs
# ---------------------------------------------------------------------------


class GeneratedStoryIdea(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    idea: str = Field(min_length=20, max_length=1500)
    logline: str = Field(min_length=10, max_length=400)
    visual_hook: str = Field(min_length=10, max_length=400)


class GeneratedPromptEnhancement(BaseModel):
    enhanced_prompt: str = Field(min_length=20, max_length=2500)
    title_suggestion: str = Field(min_length=2, max_length=200)
    improvements: list[str] = Field(min_length=1, max_length=6)


# ---------------------------------------------------------------------------
# API Request DTOs
# ---------------------------------------------------------------------------


class StoryIdeaRequest(BaseModel):
    keyword: str = Field(min_length=1, max_length=120)
    genre: Genre
    format: StoryFormat = StoryFormat.SINGLE
    episode_count: int | None = Field(default=None, ge=1, le=50)
    language: str = Field(default="English", min_length=2, max_length=32)

    @field_validator("genre", mode="before")
    @classmethod
    def _clean_genre(cls, value: Any) -> Any:
        return normalize_genre(value)


class StoryIdeaResponse(GeneratedStoryIdea):
    job_id: uuid.UUID
    genre: Genre
    format: StoryFormat
    language: str


class PromptEnhanceRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=4000)
    genre: Genre
    format: StoryFormat = StoryFormat.SINGLE
    episode_count: int | None = Field(default=None, ge=1, le=50)
    target_duration_seconds: int | None = Field(default=None, gt=0, le=3600)
    language: str = Field(default="English", min_length=2, max_length=32)

    @field_validator("genre", mode="before")
    @classmethod
    def _clean_genre(cls, value: Any) -> Any:
        return normalize_genre(value)


class StoryPromptEnhanceRequest(BaseModel):
    """Optional override when enhancing an existing persisted story's prompt."""

    prompt: str | None = Field(default=None, min_length=3, max_length=4000)


class PromptEnhanceResponse(GeneratedPromptEnhancement):
    job_id: uuid.UUID
    original_prompt: str
    story_id: uuid.UUID | None = None


class StoryCreate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    seed_keyword: str | None = Field(default=None, max_length=120)
    user_prompt: str | None = Field(default=None, max_length=4000)
    enhanced_prompt: str | None = Field(default=None, max_length=4000)
    genre: Genre
    format: StoryFormat = StoryFormat.SINGLE
    episode_count: int = Field(default=1, ge=1, le=50)
    duration_preset: DurationPreset | None = None
    target_duration_seconds: int | None = Field(default=None, gt=0, le=3600)
    language: str = Field(default="English", min_length=2, max_length=32)

    @field_validator("genre", mode="before")
    @classmethod
    def _clean_genre(cls, value: Any) -> Any:
        return normalize_genre(value)

    @field_validator("duration_preset", mode="before")
    @classmethod
    def _clean_duration_preset(cls, value: Any) -> Any:
        return normalize_duration_preset(value)

    @model_validator(mode="after")
    def _validate_story_rules(self) -> StoryCreate:
        has_seed = bool(
            (self.seed_keyword and self.seed_keyword.strip())
            or (self.user_prompt and self.user_prompt.strip())
            or (self.enhanced_prompt and self.enhanced_prompt.strip())
        )
        if not has_seed:
            raise ValueError(
                "Provide at least one of 'user_prompt', 'enhanced_prompt', or 'seed_keyword'."
            )

        if self.format == StoryFormat.SINGLE and self.episode_count != 1:
            raise ValueError("Single stories must have episode_count set to 1.")
        if self.format == StoryFormat.EPISODIC and self.episode_count < 2:
            raise ValueError("Episodic stories must have at least 2 episodes.")

        if self.target_duration_seconds is None:
            if self.duration_preset == DurationPreset.CUSTOM:
                raise ValueError(
                    "Provide 'target_duration_seconds' when duration_preset is 'custom'."
                )
            if self.duration_preset is not None:
                self.target_duration_seconds = PRESET_DURATION_SECONDS[self.duration_preset]
            else:
                self.target_duration_seconds = 180

        return self


class StoryUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    seed_keyword: str | None = Field(default=None, max_length=120)
    user_prompt: str | None = Field(default=None, max_length=4000)
    enhanced_prompt: str | None = Field(default=None, max_length=4000)
    genre: Genre | None = None
    format: StoryFormat | None = None
    episode_count: int | None = Field(default=None, ge=1, le=50)
    duration_preset: DurationPreset | None = None
    target_duration_seconds: int | None = Field(default=None, gt=0, le=3600)
    language: str | None = Field(default=None, min_length=2, max_length=32)

    @field_validator("genre", mode="before")
    @classmethod
    def _clean_genre(cls, value: Any) -> Any:
        return normalize_genre(value)

    @field_validator("duration_preset", mode="before")
    @classmethod
    def _clean_duration_preset(cls, value: Any) -> Any:
        return normalize_duration_preset(value)


# ---------------------------------------------------------------------------
# API Response DTOs
# ---------------------------------------------------------------------------


class EpisodeBriefResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    episode_number: int
    title: str | None
    target_duration_seconds: int
    status: str
    continuity_valid: bool | None
    script_approved_at: datetime | None


class StorySummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    seed_keyword: str | None
    genre: Genre
    format: StoryFormat
    episode_count: int
    duration_preset: str | None
    target_duration_seconds: int
    language: str
    status: StoryStatus
    created_at: datetime
    updated_at: datetime


class StoryResponse(StorySummaryResponse):
    user_prompt: str | None
    enhanced_prompt: str | None
    synopsis: str | None
    main_plots: list[str] | None
    sub_plots: list[str] | None
    character_arcs: list[dict[str, Any]] | None
    episode_plans: list[dict[str, Any]] | None
    outline_approved_at: datetime | None
    episodes: list[EpisodeBriefResponse] = Field(default_factory=list)

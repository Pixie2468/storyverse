"""Pydantic schemas for Script Studio outlines, episode drafts, continuity, and CTAs."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, computed_field

from storyverse.modules.scripts.models import EpisodeStatus
from storyverse.modules.stories.models import StoryStatus

# ---------------------------------------------------------------------------
# Outline schemas
# ---------------------------------------------------------------------------


class CharacterArc(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    arc: str = Field(min_length=5, max_length=1000)


class EpisodePlan(BaseModel):
    episode_number: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=200)
    summary: str = Field(min_length=10, max_length=1000)
    cliffhanger_or_ending: str = Field(min_length=5, max_length=600)


class GeneratedOutline(BaseModel):
    """Structured LLM output for a StoryVerse outline."""

    synopsis: str = Field(min_length=30, max_length=4000)
    main_plots: list[str] = Field(min_length=1, max_length=8)
    sub_plots: list[str] = Field(default_factory=list, max_length=8)
    character_arcs: list[CharacterArc] = Field(default_factory=list, max_length=12)
    episode_plans: list[EpisodePlan] = Field(min_length=1, max_length=50)


class OutlineGenerateRequest(BaseModel):
    instructions: str | None = Field(default=None, max_length=2000)


class OutlineUpdateRequest(BaseModel):
    synopsis: str | None = Field(default=None, min_length=10, max_length=4000)
    main_plots: list[str] | None = None
    sub_plots: list[str] | None = None
    character_arcs: list[CharacterArc] | None = None
    episode_plans: list[EpisodePlan] | None = None


class OutlineApproveRequest(BaseModel):
    approved: bool = True


class OutlineResponse(BaseModel):
    story_id: uuid.UUID
    job_id: uuid.UUID | None = None
    status: StoryStatus
    synopsis: str | None
    main_plots: list[str] | None
    sub_plots: list[str] | None
    character_arcs: list[CharacterArc] | None
    episode_plans: list[EpisodePlan] | None
    outline_approved_at: datetime | None


# ---------------------------------------------------------------------------
# Script scene & continuity schemas
# ---------------------------------------------------------------------------


class DialogueLine(BaseModel):
    speaker: str = Field(min_length=1, max_length=80)
    line: str = Field(min_length=1, max_length=1500)
    direction: str | None = Field(default=None, max_length=240)


class ScriptScene(BaseModel):
    scene_number: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=200)
    slugline: str = Field(min_length=2, max_length=200)
    estimated_duration_seconds: int = Field(ge=5, le=1800)
    action_opening: str = Field(min_length=5, max_length=3000)
    dialogue: list[DialogueLine] = Field(default_factory=list)
    action_closing: str = Field(min_length=5, max_length=3000)


class CharacterStateSnapshot(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    location: str = Field(min_length=1, max_length=200)
    emotional_state: str = Field(min_length=1, max_length=200)
    physical_state: str | None = Field(default=None, max_length=200)
    key_knowledge: str | None = Field(default=None, max_length=400)


class ContinuityState(BaseModel):
    """Rolling narrative state snapshot passed into Episode N+1 (never includes Follow CTA)."""

    ending_location: str = Field(min_length=1, max_length=240)
    time_of_day: str = Field(min_length=1, max_length=120)
    character_states: list[CharacterStateSnapshot] = Field(default_factory=list)
    open_threads: list[str] = Field(default_factory=list)
    key_props: list[str] = Field(default_factory=list)
    last_scene_summary: str = Field(min_length=10, max_length=1500)
    closing_beat: str = Field(min_length=5, max_length=800)


class ContinuityCheckResult(BaseModel):
    valid: bool
    notes: str = Field(min_length=1, max_length=1500)
    issues: list[str] = Field(default_factory=list)


class GeneratedEpisodeDraft(BaseModel):
    """Structured LLM output for a single episode draft script."""

    title: str = Field(min_length=1, max_length=200)
    scenes: list[ScriptScene] = Field(min_length=1, max_length=30)
    continuity_state: ContinuityState
    continuity_check: ContinuityCheckResult
    # Isolated outside scenes, script_text, and continuity_state.
    suggested_follow_cta: str | None = Field(default=None, max_length=400)


class SceneBeat(BaseModel):
    """Single planned scene beat produced before writing individual scenes."""

    scene_number: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=200)
    slugline: str = Field(min_length=2, max_length=200)
    target_duration_seconds: int = Field(ge=15, le=180)
    beat_summary: str = Field(min_length=15, max_length=1200)
    characters_present: list[str] = Field(default_factory=list)
    opening_connection: str = Field(min_length=5, max_length=600)
    ending_hook: str = Field(min_length=5, max_length=600)


class GeneratedEpisodeBeatSheet(BaseModel):
    """Structured scene-by-scene blueprint for one episode."""

    title: str = Field(min_length=1, max_length=200)
    beats: list[SceneBeat] = Field(min_length=1, max_length=30)


class GeneratedSingleScene(BaseModel):
    """Structured LLM output for ONE full-length screenplay scene."""

    scene: ScriptScene
    scene_end_summary: str = Field(min_length=10, max_length=800)


class GeneratedEpisodeFinalize(BaseModel):
    """Post-generation continuity snapshot, validation check, and optional isolated CTA."""

    continuity_state: ContinuityState
    continuity_check: ContinuityCheckResult
    # Isolated outside scenes, script_text, and continuity_state.
    suggested_follow_cta: str | None = Field(default=None, max_length=400)


# ---------------------------------------------------------------------------
# Episode API Request / Response DTOs
# ---------------------------------------------------------------------------


class EpisodeScriptGenerateRequest(BaseModel):
    instructions: str | None = Field(default=None, max_length=2000)
    include_follow_cta_suggestion: bool = False


class AllEpisodesGenerateRequest(BaseModel):
    instructions: str | None = Field(default=None, max_length=2000)
    include_follow_cta_suggestion: bool = False
    overwrite: bool = False


class EpisodeUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    script_scenes: list[ScriptScene] | None = Field(default=None, min_length=1)
    # Stored independently; excluded from continuity context & validation.
    follow_cta: str | None = Field(default=None, max_length=500)


class EpisodeApproveRequest(BaseModel):
    approved: bool = True


class EpisodeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    story_id: uuid.UUID
    episode_number: int
    title: str | None
    script_text: str | None
    script_scenes: list[dict[str, Any]] | None
    follow_cta: str | None
    continuity_state: dict[str, Any] | None
    continuity_valid: bool | None
    continuity_notes: str | None
    target_duration_seconds: int
    status: EpisodeStatus
    script_approved_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def follow_cta_enabled(self) -> bool:
        return bool(self.follow_cta and self.follow_cta.strip())

    @computed_field
    @property
    def estimated_duration_seconds(self) -> int:
        if not self.script_scenes:
            return 0
        return sum(int(sc.get("estimated_duration_seconds") or 0) for sc in self.script_scenes)

    @computed_field
    @property
    def dialogue_words(self) -> int:
        if not self.script_scenes:
            return 0
        total = 0
        for sc in self.script_scenes:
            for line in sc.get("dialogue") or []:
                text = line.get("line", "")
                if isinstance(text, str):
                    total += len(text.split())
        return total

    @computed_field
    @property
    def total_words(self) -> int:
        if not self.script_scenes:
            return 0
        total = self.dialogue_words
        for sc in self.script_scenes:
            opening = sc.get("action_opening", "")
            closing = sc.get("action_closing", "")
            if isinstance(opening, str):
                total += len(opening.split())
            if isinstance(closing, str):
                total += len(closing.split())
        return total


class EpisodeGenerationResponse(BaseModel):
    job_id: uuid.UUID
    episode: EpisodeResponse
    continuity_issues: list[str] = Field(default_factory=list)


class ContinuityValidateResponse(BaseModel):
    job_id: uuid.UUID
    episode_id: uuid.UUID
    episode_number: int
    valid: bool
    notes: str
    issues: list[str] = Field(default_factory=list)

"""Script Studio ORM models (episodes, scripts, continuity, CTA separation)."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from storyverse.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum

if TYPE_CHECKING:
    from storyverse.modules.productions.models import Production
    from storyverse.modules.stories.models import Story


class EpisodeStatus(StrEnum):
    DRAFT = "draft"
    SCRIPT_GENERATED = "script_generated"
    SCRIPT_APPROVED = "script_approved"
    STORYBOARD_READY = "storyboard_ready"
    RENDERING = "rendering"
    COMPLETED = "completed"
    FAILED = "failed"


class Episode(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "episodes"
    __table_args__ = (
        UniqueConstraint("story_id", "episode_number", name="uq_episodes_story_number"),
        CheckConstraint("episode_number >= 1", name="ck_episodes_number_pos"),
        CheckConstraint(
            "target_duration_seconds > 0", name="ck_episodes_target_duration_pos"
        ),
    )

    story_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    episode_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str | None] = mapped_column(String(200))

    script_text: Mapped[str | None] = mapped_column(Text)
    script_scenes: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB)

    # Stored separately so it is NEVER included in LLM continuity context for episode N+1.
    follow_cta: Mapped[str | None] = mapped_column(Text)

    # Rolling state snapshot passed into episode N+1 (location, character states, open threads, etc.).
    continuity_state: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    continuity_valid: Mapped[bool | None] = mapped_column(Boolean)
    continuity_notes: Mapped[str | None] = mapped_column(Text)

    target_duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[EpisodeStatus] = mapped_column(
        str_enum(EpisodeStatus),
        default=EpisodeStatus.DRAFT,
        nullable=False,
        index=True,
    )
    script_approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    story: Mapped[Story] = relationship(back_populates="episodes")
    productions: Mapped[list[Production]] = relationship(
        back_populates="episode",
        cascade="all, delete-orphan",
    )

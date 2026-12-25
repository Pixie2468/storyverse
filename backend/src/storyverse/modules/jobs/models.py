"""Shared generation job tracking ORM models."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from storyverse.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum

if TYPE_CHECKING:
    from storyverse.modules.productions.models import Production
    from storyverse.modules.stories.models import Story


class JobType(StrEnum):
    IDEA_GENERATION = "idea_generation"
    PROMPT_ENHANCEMENT = "prompt_enhancement"
    OUTLINE_GENERATION = "outline_generation"
    SCRIPT_GENERATION = "script_generation"
    CONTINUITY_CHECK = "continuity_check"
    CHARACTER_GENERATION = "character_generation"
    STORYBOARD_GENERATION = "storyboard_generation"
    VIDEO_GENERATION = "video_generation"
    SCRIPT_EXPORT = "script_export"
    SOCIAL_UPLOAD = "social_upload"


class JobStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class GenerationJob(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "generation_jobs"
    __table_args__ = (
        CheckConstraint(
            "progress_pct >= 0 AND progress_pct <= 100",
            name="ck_generation_jobs_progress_range",
        ),
        Index("ix_generation_jobs_status_type", "status", "job_type"),
    )

    story_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("stories.id", ondelete="CASCADE"), index=True
    )
    episode_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("episodes.id", ondelete="CASCADE"), index=True
    )
    production_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("productions.id", ondelete="CASCADE"), index=True
    )

    job_type: Mapped[JobType] = mapped_column(str_enum(JobType), nullable=False)
    status: Mapped[JobStatus] = mapped_column(
        str_enum(JobStatus), default=JobStatus.PENDING, nullable=False
    )
    progress_pct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    provider: Mapped[str | None] = mapped_column(String(64))
    external_job_id: Mapped[str | None] = mapped_column(String(255))
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    result: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    error_message: Mapped[str | None] = mapped_column(Text)

    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    story: Mapped[Story | None] = relationship(back_populates="jobs")
    production: Mapped[Production | None] = relationship(back_populates="jobs")

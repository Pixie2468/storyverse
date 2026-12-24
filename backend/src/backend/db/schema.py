"""SQLAlchemy 2.x async ORM schema for StoryVerse."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .session import Base

# ---------------------------------------------------------------------------
# Enums (stored as VARCHAR + CHECK constraint for easy Alembic migrations)
# ---------------------------------------------------------------------------


class Genre(StrEnum):
    FANTASY = "fantasy"
    SCIFI = "scifi"
    INFORMATIONAL = "informational"
    EDUCATIONAL = "educational"
    PROMOTIONAL = "promotional"
    ACTION = "action"
    ADVENTURE = "adventure"
    ROMANCE = "romance"
    COMEDY = "comedy"
    ROMCOM = "romcom"
    HORROR = "horror"
    MYSTERY = "mystery"
    THRILLER = "thriller"
    DRAMA = "drama"
    HISTORICAL = "historical"


class StoryFormat(StrEnum):
    SINGLE = "single"
    EPISODIC = "episodic"


class StoryStatus(StrEnum):
    DRAFT = "draft"
    OUTLINE_PENDING_APPROVAL = "outline_pending_approval"
    OUTLINE_APPROVED = "outline_approved"
    SCRIPT_PENDING_APPROVAL = "script_pending_approval"
    SCRIPT_APPROVED = "script_approved"
    IN_PRODUCTION = "in_production"
    COMPLETED = "completed"


class EpisodeStatus(StrEnum):
    DRAFT = "draft"
    SCRIPT_GENERATED = "script_generated"
    SCRIPT_APPROVED = "script_approved"
    STORYBOARD_READY = "storyboard_ready"
    RENDERING = "rendering"
    COMPLETED = "completed"
    FAILED = "failed"


class CharacterSource(StrEnum):
    USER_UPLOAD = "user_upload"
    AI_GENERATED = "ai_generated"
    AI_AVATAR = "ai_avatar"


class CharacterMode(StrEnum):
    SINGLE = "single"
    MULTIPLE = "multiple"
    HYBRID = "hybrid"
    NO_FACE_AVATAR = "no_face_avatar"


class AspectRatio(StrEnum):
    LANDSCAPE = "16:9"
    PORTRAIT = "9:16"
    SQUARE = "1:1"


class VisualStyle(StrEnum):
    ANIMATION_3D = "3d_animation"
    ANIMATION_2D = "2d_animation"
    REAL_PERSON = "real_person"


class ProductionStatus(StrEnum):
    DRAFT = "draft"
    STORYBOARD_PENDING = "storyboard_pending"
    STORYBOARD_READY = "storyboard_ready"
    VIDEO_PENDING = "video_pending"
    RENDERING = "rendering"
    COMPLETED = "completed"
    FAILED = "failed"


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


class SocialPlatform(StrEnum):
    YOUTUBE = "youtube"
    INSTAGRAM = "instagram"
    FACEBOOK = "facebook"


class PublishStatus(StrEnum):
    DRAFT = "draft"
    SCHEDULED = "scheduled"
    UPLOADING = "uploading"
    PUBLISHED = "published"
    FAILED = "failed"


class TransitionFromPrev(StrEnum):
    CUT = "cut"
    CONTINUE = "continue"
    SCENE_BREAK = "scene_break"


def _str_enum(enum_cls: type[StrEnum], *, length: int = 32) -> Enum:
    """Create a portable VARCHAR-backed Enum using StrEnum values."""
    return Enum(
        enum_cls,
        values_callable=lambda members: [m.value for m in members],
        native_enum=False,
        create_constraint=True,
        validate_strings=True,
        length=length,
    )


# ---------------------------------------------------------------------------
# Mixins
# ---------------------------------------------------------------------------


class UUIDPrimaryKeyMixin:
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


# ---------------------------------------------------------------------------
# 1. Story Creation & Script Studio Outline
# ---------------------------------------------------------------------------


class Story(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "stories"
    __table_args__ = (
        CheckConstraint("episode_count >= 1", name="ck_stories_episode_count_pos"),
        CheckConstraint(
            "target_duration_seconds > 0", name="ck_stories_target_duration_pos"
        ),
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    seed_keyword: Mapped[str | None] = mapped_column(String(120))
    user_prompt: Mapped[str | None] = mapped_column(Text)
    enhanced_prompt: Mapped[str | None] = mapped_column(Text)

    genre: Mapped[Genre] = mapped_column(_str_enum(Genre), nullable=False, index=True)
    format: Mapped[StoryFormat] = mapped_column(
        _str_enum(StoryFormat), default=StoryFormat.SINGLE, nullable=False
    )
    episode_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    # Optional UI preset label (e.g. "1-3 mins", "3-5 mins", "custom")
    duration_preset: Mapped[str | None] = mapped_column(String(32))
    target_duration_seconds: Mapped[int] = mapped_column(
        Integer, default=180, nullable=False
    )

    # Script Studio: Outline
    synopsis: Mapped[str | None] = mapped_column(Text)
    main_plots: Mapped[list[str] | None] = mapped_column(JSONB)
    sub_plots: Mapped[list[str] | None] = mapped_column(JSONB)
    outline_approved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    status: Mapped[StoryStatus] = mapped_column(
        _str_enum(StoryStatus), default=StoryStatus.DRAFT, nullable=False, index=True
    )

    episodes: Mapped[list[Episode]] = relationship(
        back_populates="story",
        cascade="all, delete-orphan",
        order_by="Episode.episode_number",
    )
    characters: Mapped[list[Character]] = relationship(back_populates="story")
    productions: Mapped[list[Production]] = relationship(
        back_populates="story",
        cascade="all, delete-orphan",
    )
    jobs: Mapped[list[GenerationJob]] = relationship(
        back_populates="story",
        cascade="all, delete-orphan",
    )


# ---------------------------------------------------------------------------
# 2. Script Studio: Episodes, Scripts, Continuity & CTA Separation
# ---------------------------------------------------------------------------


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

    # Stored separately so it is excluded from LLM continuity context for the next episode.
    follow_cta: Mapped[str | None] = mapped_column(Text)

    # Rolling state snapshot passed into episode N+1 (location, character states, open threads, etc.).
    continuity_state: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    continuity_valid: Mapped[bool | None] = mapped_column(Boolean)
    continuity_notes: Mapped[str | None] = mapped_column(Text)

    target_duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[EpisodeStatus] = mapped_column(
        _str_enum(EpisodeStatus),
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


# ---------------------------------------------------------------------------
# 3. Character Vault (Characters & AI Avatars)
# ---------------------------------------------------------------------------


class Character(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "characters"

    # Nullable so avatars/characters can be global/reusable across stories or scoped to one project.
    story_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("stories.id", ondelete="SET NULL"), index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    source: Mapped[CharacterSource] = mapped_column(
        _str_enum(CharacterSource), nullable=False, index=True
    )
    description: Mapped[str | None] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(String(1024))
    voice_id: Mapped[str | None] = mapped_column(String(128))
    avatar_provider_ref: Mapped[str | None] = mapped_column(String(255))
    attributes: Mapped[dict[str, Any] | None] = mapped_column(JSONB)

    story: Mapped[Story | None] = relationship(back_populates="characters")
    production_links: Mapped[list[ProductionCharacter]] = relationship(
        back_populates="character",
        cascade="all, delete-orphan",
    )


# ---------------------------------------------------------------------------
# 4. Production Studio (Video Runs & Storyboards)
# ---------------------------------------------------------------------------


class Production(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "productions"
    __table_args__ = (
        CheckConstraint(
            "duration_seconds IS NULL OR duration_seconds > 0",
            name="ck_productions_duration_pos",
        ),
    )

    story_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Nullable to allow importing an external/custom script directly in Production Studio.
    episode_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("episodes.id", ondelete="CASCADE"), index=True
    )
    imported_script_text: Mapped[str | None] = mapped_column(Text)

    aspect_ratio: Mapped[AspectRatio] = mapped_column(
        _str_enum(AspectRatio, length=16),
        default=AspectRatio.LANDSCAPE,
        nullable=False,
    )
    visual_style: Mapped[VisualStyle] = mapped_column(
        _str_enum(VisualStyle),
        default=VisualStyle.ANIMATION_3D,
        nullable=False,
    )
    character_mode: Mapped[CharacterMode] = mapped_column(
        _str_enum(CharacterMode),
        default=CharacterMode.SINGLE,
        nullable=False,
    )

    include_audio: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    include_lipsync: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    include_follow_cta: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )

    status: Mapped[ProductionStatus] = mapped_column(
        _str_enum(ProductionStatus),
        default=ProductionStatus.DRAFT,
        nullable=False,
        index=True,
    )
    video_url: Mapped[str | None] = mapped_column(String(1024))
    thumbnail_url: Mapped[str | None] = mapped_column(String(1024))
    duration_seconds: Mapped[float | None] = mapped_column(Float)

    # Visual continuity link for episodic video generation.
    last_frame_url: Mapped[str | None] = mapped_column(String(1024))
    previous_production_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("productions.id", ondelete="SET NULL")
    )

    style_bible: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    scene_anchors: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    music_url: Mapped[str | None] = mapped_column(
        String(1024),
        nullable=True,
        default=None,
    )

    story: Mapped[Story] = relationship(back_populates="productions")
    episode: Mapped[Episode | None] = relationship(back_populates="productions")
    character_links: Mapped[list[ProductionCharacter]] = relationship(
        back_populates="production",
        cascade="all, delete-orphan",
    )
    storyboard_frames: Mapped[list[StoryboardFrame]] = relationship(
        back_populates="production",
        cascade="all, delete-orphan",
        order_by="StoryboardFrame.scene_number",
    )
    publications: Mapped[list[Publication]] = relationship(
        back_populates="production",
        cascade="all, delete-orphan",
    )
    jobs: Mapped[list[GenerationJob]] = relationship(
        back_populates="production",
        cascade="all, delete-orphan",
    )


class ProductionCharacter(Base):
    __tablename__ = "production_characters"

    production_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("productions.id", ondelete="CASCADE"), primary_key=True
    )
    character_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("characters.id", ondelete="CASCADE"), primary_key=True
    )
    role_name: Mapped[str | None] = mapped_column(String(120))

    production: Mapped[Production] = relationship(back_populates="character_links")
    character: Mapped[Character] = relationship(back_populates="production_links")


class StoryboardFrame(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "storyboard_frames"
    __table_args__ = (
        UniqueConstraint(
            "production_id", "scene_number", name="uq_storyboard_production_scene"
        ),
        CheckConstraint("scene_number >= 1", name="ck_storyboard_scene_pos"),
        CheckConstraint("duration_seconds > 0", name="ck_storyboard_duration_pos"),
    )

    production_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("productions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scene_number: Mapped[int] = mapped_column(Integer, nullable=False)
    visual_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    dialogue_text: Mapped[str | None] = mapped_column(Text)
    camera_notes: Mapped[str | None] = mapped_column(String(255))
    duration_seconds: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)

    scene_key: Mapped[str] = mapped_column(String(255))
    shot_type: Mapped[str | None] = mapped_column(String(255))
    transition_from_prev: Mapped[TransitionFromPrev] = mapped_column(
        _str_enum(TransitionFromPrev), nullable=False
    )
    end_frame_url: Mapped[str | None] = mapped_column(String(1024))

    image_url: Mapped[str | None] = mapped_column(String(1024))
    clip_url: Mapped[str | None] = mapped_column(String(1024))
    audio_url: Mapped[str | None] = mapped_column(String(1024))
    # List of Character UUID strings appearing in this shot.
    character_ids: Mapped[list[str] | None] = mapped_column(JSONB)
    approved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    production: Mapped[Production] = relationship(back_populates="storyboard_frames")


# ---------------------------------------------------------------------------
# 5. Distribution Centre (Ready for Phase 2 Social Uploads & Scheduling)
# ---------------------------------------------------------------------------


class Publication(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "publications"
    __table_args__ = (
        Index("ix_publications_status_scheduled_at", "status", "scheduled_at"),
    )

    production_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("productions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    platform: Mapped[SocialPlatform] = mapped_column(
        _str_enum(SocialPlatform), nullable=False
    )
    status: Mapped[PublishStatus] = mapped_column(
        _str_enum(PublishStatus), default=PublishStatus.DRAFT, nullable=False
    )

    title: Mapped[str | None] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    tags: Mapped[list[str] | None] = mapped_column(JSONB)

    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    timezone: Mapped[str | None] = mapped_column(String(64))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    external_post_id: Mapped[str | None] = mapped_column(String(255))
    external_post_url: Mapped[str | None] = mapped_column(String(1024))
    error_message: Mapped[str | None] = mapped_column(Text)

    production: Mapped[Production] = relationship(back_populates="publications")


# ---------------------------------------------------------------------------
# Async Jobs Tracker (LLM, Storyboard, Video, Export, Upload)
# ---------------------------------------------------------------------------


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

    job_type: Mapped[JobType] = mapped_column(_str_enum(JobType), nullable=False)
    status: Mapped[JobStatus] = mapped_column(
        _str_enum(JobStatus), default=JobStatus.PENDING, nullable=False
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

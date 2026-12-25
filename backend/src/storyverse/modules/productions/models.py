"""Production Studio ORM models (preserved from initial schema)."""

from __future__ import annotations

import uuid
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from storyverse.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from storyverse.modules.characters.models import CharacterMode

if TYPE_CHECKING:
    from storyverse.modules.characters.models import Character
    from storyverse.modules.distribution.models import Publication
    from storyverse.modules.jobs.models import GenerationJob
    from storyverse.modules.scripts.models import Episode
    from storyverse.modules.stories.models import Story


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


class TransitionFromPrev(StrEnum):
    CUT = "cut"
    CONTINUE = "continue"
    SCENE_BREAK = "scene_break"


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
        str_enum(AspectRatio, length=16),
        default=AspectRatio.LANDSCAPE,
        nullable=False,
    )
    visual_style: Mapped[VisualStyle] = mapped_column(
        str_enum(VisualStyle),
        default=VisualStyle.ANIMATION_3D,
        nullable=False,
    )
    character_mode: Mapped[CharacterMode] = mapped_column(
        str_enum(CharacterMode),
        default=CharacterMode.SINGLE,
        nullable=False,
    )

    include_audio: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    include_lipsync: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    include_follow_cta: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )

    status: Mapped[ProductionStatus] = mapped_column(
        str_enum(ProductionStatus),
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
        str_enum(TransitionFromPrev), nullable=False
    )
    end_frame_url: Mapped[str | None] = mapped_column(String(1024))

    image_url: Mapped[str | None] = mapped_column(String(1024))
    clip_url: Mapped[str | None] = mapped_column(String(1024))
    audio_url: Mapped[str | None] = mapped_column(String(1024))
    # List of Character UUID strings appearing in this shot.
    character_ids: Mapped[list[str] | None] = mapped_column(JSONB)
    approved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    production: Mapped[Production] = relationship(back_populates="storyboard_frames")

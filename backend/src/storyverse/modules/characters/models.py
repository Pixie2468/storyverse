"""Character Vault ORM models (preserved from initial schema)."""

from __future__ import annotations

import uuid
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from storyverse.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum

if TYPE_CHECKING:
    from storyverse.modules.productions.models import ProductionCharacter
    from storyverse.modules.stories.models import Story


class CharacterSource(StrEnum):
    USER_UPLOAD = "user_upload"
    AI_GENERATED = "ai_generated"
    AI_AVATAR = "ai_avatar"


class CharacterMode(StrEnum):
    SINGLE = "single"
    MULTIPLE = "multiple"
    HYBRID = "hybrid"
    NO_FACE_AVATAR = "no_face_avatar"


class Character(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "characters"

    # Nullable so avatars/characters can be global/reusable across stories or scoped to one project.
    story_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("stories.id", ondelete="SET NULL"), index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    source: Mapped[CharacterSource] = mapped_column(
        str_enum(CharacterSource), nullable=False, index=True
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

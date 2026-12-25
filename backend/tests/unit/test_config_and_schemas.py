"""Unit tests for Settings, Story DTO validation, and SQLAlchemy ORM mapping."""

from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from pydantic import ValidationError
from sqlalchemy.orm import configure_mappers

import storyverse.db.models  # noqa: F401
from storyverse.config import Settings
from storyverse.db.base import Base
from storyverse.modules.stories.models import Genre, StoryFormat
from storyverse.modules.stories.schemas import (
    DurationPreset,
    StoryCreate,
    derive_story_title,
)


class TestConfigAndModels(unittest.TestCase):
    def test_settings_loads_env_vars_with_type_annotations(self) -> None:
        env = {
            "DATABASE_URL": "postgresql+asyncpg://u:p@db:5432/sv",
            "AI_PROVIDER": "gemini",
            "AI_MODEL": "gemini-2.5-flash",
            "AI_PROVIDER_API_KEY": "secret-test-key",
            "STATIC_DIR": "/tmp/static",
        }
        with patch.dict(os.environ, env, clear=False):
            cfg = Settings(_env_file=None)

        self.assertEqual(cfg.database_url, "postgresql+asyncpg://u:p@db:5432/sv")
        self.assertEqual(cfg.sync_database_url, "postgresql://u:p@db:5432/sv")
        self.assertEqual(cfg.ai_provider, "gemini")
        self.assertEqual(cfg.ai_model, "gemini-2.5-flash")
        self.assertEqual(cfg.resolved_llm_model, "gemini/gemini-2.5-flash")
        self.assertEqual(cfg.ai_provider_api_key, "secret-test-key")
        self.assertEqual(cfg.static_dir, "/tmp/static")

    def test_resolved_llm_model_preserves_prefixed_model(self) -> None:
        cfg = Settings(
            _env_file=None,
            ai_provider="gemini",
            ai_model="openai/gpt-4o-mini",
        )
        self.assertEqual(cfg.resolved_llm_model, "openai/gpt-4o-mini")

    def test_orm_mappers_and_tables_registered(self) -> None:
        configure_mappers()
        expected_tables = {
            "stories",
            "episodes",
            "characters",
            "productions",
            "production_characters",
            "storyboard_frames",
            "publications",
            "generation_jobs",
        }
        self.assertTrue(expected_tables.issubset(set(Base.metadata.tables.keys())))


class TestStorySchemas(unittest.TestCase):
    def test_genre_and_duration_preset_normalization(self) -> None:
        dto = StoryCreate(
            user_prompt="An orbital engineer decodes a mysterious pulsing signal.",
            genre="Sci-Fi",  # type: ignore[arg-type]
            format=StoryFormat.EPISODIC,
            episode_count=4,
            duration_preset="3-5 min",  # type: ignore[arg-type]
        )
        self.assertEqual(dto.genre, Genre.SCIFI)
        self.assertEqual(dto.duration_preset, DurationPreset.THREE_TO_FIVE)
        self.assertEqual(dto.target_duration_seconds, 240)

    def test_single_story_rejects_multiple_episodes(self) -> None:
        with self.assertRaises(ValidationError):
            StoryCreate(
                user_prompt="A short tale.",
                genre=Genre.DRAMA,
                format=StoryFormat.SINGLE,
                episode_count=3,
            )

    def test_episodic_story_requires_at_least_two_episodes(self) -> None:
        with self.assertRaises(ValidationError):
            StoryCreate(
                user_prompt="A serialized tale.",
                genre=Genre.MYSTERY,
                format=StoryFormat.EPISODIC,
                episode_count=1,
            )

    def test_custom_duration_requires_explicit_seconds(self) -> None:
        with self.assertRaises(ValidationError):
            StoryCreate(
                user_prompt="A custom length tale.",
                genre=Genre.FANTASY,
                format=StoryFormat.SINGLE,
                duration_preset=DurationPreset.CUSTOM,
            )

    def test_requires_prompt_or_keyword(self) -> None:
        with self.assertRaises(ValidationError):
            StoryCreate(
                genre=Genre.FANTASY,
                format=StoryFormat.SINGLE,
            )

    def test_derive_story_title(self) -> None:
        self.assertEqual(
            derive_story_title(
                explicit_title="  My Custom Title  ",
                user_prompt="ignored prompt",
                enhanced_prompt=None,
                seed_keyword=None,
                genre=Genre.ACTION,
            ),
            "My Custom Title",
        )
        self.assertEqual(
            derive_story_title(
                explicit_title=None,
                user_prompt="a young cartographer discovers hidden moving stars tonight.",
                enhanced_prompt=None,
                seed_keyword=None,
                genre=Genre.FANTASY,
            ),
            "A young cartographer discovers hidden moving",
        )


if __name__ == "__main__":
    unittest.main()

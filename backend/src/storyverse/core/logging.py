"""Logging configuration for StoryVerse."""

from __future__ import annotations

import logging


def configure_logging(level: str = "INFO") -> None:
    """Configure root logging with a clean, consistent format."""
    resolved_level = getattr(logging, level.upper(), logging.INFO)
    logging.basicConfig(
        level=resolved_level,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        force=False,
    )
    logging.getLogger("storyverse").setLevel(resolved_level)

"""Import all domain ORM models so SQLAlchemy registers every table and relationship."""

from storyverse.modules.characters.models import Character
from storyverse.modules.distribution.models import Publication
from storyverse.modules.jobs.models import GenerationJob
from storyverse.modules.productions.models import (
    Production,
    ProductionCharacter,
    StoryboardFrame,
)
from storyverse.modules.scripts.models import Episode
from storyverse.modules.stories.models import Story

__all__ = [
    "Character",
    "Episode",
    "GenerationJob",
    "Production",
    "ProductionCharacter",
    "Publication",
    "Story",
    "StoryboardFrame",
]

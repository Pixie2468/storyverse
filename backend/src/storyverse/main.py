"""FastAPI application factory and router mounting for StoryVerse."""

from __future__ import annotations

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import storyverse.db.models  # noqa: F401
from storyverse.config import settings
from storyverse.core.exceptions import register_exception_handlers
from storyverse.core.logging import configure_logging
from storyverse.db.session import create_tables, engine
from storyverse.modules.jobs.router import router as jobs_router
from storyverse.modules.scripts.router import router as scripts_router
from storyverse.modules.stories.router import router as stories_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
    """Manage application startup and shutdown lifecycle."""
    configure_logging(settings.log_level)
    if settings.auto_create_tables:
        logger.info("AUTO_CREATE_TABLES=true — ensuring database schema exists.")
        await create_tables()
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    """Create and configure the StoryVerse FastAPI application."""
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        debug=settings.debug,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    @app.get("/health", tags=["Health"])
    async def health_check() -> dict[str, str]:
        return {
            "status": "ok",
            "service": settings.app_name,
            "version": settings.app_version,
        }

    api_prefix = settings.api_v1_prefix.rstrip("/")
    app.include_router(stories_router, prefix=api_prefix)
    app.include_router(scripts_router, prefix=api_prefix)
    app.include_router(jobs_router, prefix=api_prefix)

    return app


app = create_app()

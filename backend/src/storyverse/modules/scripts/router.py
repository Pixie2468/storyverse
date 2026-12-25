"""FastAPI routes for Script Studio (outline, scene-by-scene SSE drafts, continuity, approvals)."""

from __future__ import annotations

import json
import uuid
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from storyverse.db.session import get_db
from storyverse.integrations.llm.base import LLMProvider
from storyverse.integrations.llm.litellm_client import get_llm_provider
from storyverse.modules.scripts import service
from storyverse.modules.scripts.schemas import (
    AllEpisodesGenerateRequest,
    ContinuityValidateResponse,
    EpisodeApproveRequest,
    EpisodeGenerationResponse,
    EpisodeResponse,
    EpisodeScriptGenerateRequest,
    EpisodeUpdateRequest,
    OutlineApproveRequest,
    OutlineGenerateRequest,
    OutlineResponse,
    OutlineUpdateRequest,
)

router = APIRouter(prefix="/stories/{story_id}", tags=["Scripts"])


def _format_sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/outline/generate", response_model=OutlineResponse)
async def generate_outline_endpoint(
    story_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    llm: Annotated[LLMProvider, Depends(get_llm_provider)],
    payload: OutlineGenerateRequest | None = None,
) -> OutlineResponse:
    """Generate a structured outline (synopsis, main plots, sub-plots, arcs, episode plan)."""
    return await service.generate_outline(
        db,
        llm,
        story_id,
        instructions=payload.instructions if payload else None,
    )


@router.patch("/outline", response_model=OutlineResponse)
async def update_outline_endpoint(
    story_id: uuid.UUID,
    payload: OutlineUpdateRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> OutlineResponse:
    """Edit story outline fields (resets outline approval)."""
    return await service.update_outline(db, story_id, payload)


@router.post("/outline/approve", response_model=OutlineResponse)
async def approve_outline_endpoint(
    story_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    payload: OutlineApproveRequest | None = None,
) -> OutlineResponse:
    """Approve or reopen a story outline."""
    approved = payload.approved if payload else True
    return await service.approve_outline(db, story_id, approved=approved)


@router.get("/episodes", response_model=list[EpisodeResponse])
async def list_episodes_endpoint(
    story_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[EpisodeResponse]:
    """List all episodes and script drafts for a story."""
    episodes = await service.list_episodes(db, story_id)
    return [EpisodeResponse.model_validate(ep) for ep in episodes]


@router.get("/episodes/{episode_number}", response_model=EpisodeResponse)
async def get_episode_endpoint(
    story_id: uuid.UUID,
    episode_number: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> EpisodeResponse:
    """Retrieve a single episode draft."""
    episode = await service.get_episode(db, story_id, episode_number)
    return EpisodeResponse.model_validate(episode)


@router.post("/episodes/generate", response_model=list[EpisodeGenerationResponse])
async def generate_all_episode_drafts_endpoint(
    story_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    llm: Annotated[LLMProvider, Depends(get_llm_provider)],
    payload: AllEpisodesGenerateRequest | None = None,
) -> list[EpisodeGenerationResponse]:
    """Generate draft scripts sequentially for all episodes to preserve continuity."""
    return await service.generate_all_episode_drafts(
        db,
        llm,
        story_id,
        payload or AllEpisodesGenerateRequest(),
    )


@router.post("/episodes/{episode_number}/generate/stream")
async def stream_episode_draft_endpoint(
    story_id: uuid.UUID,
    episode_number: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    llm: Annotated[LLMProvider, Depends(get_llm_provider)],
    payload: EpisodeScriptGenerateRequest | None = None,
) -> StreamingResponse:
    """Stream ONE episode draft scene-by-scene over SSE (beat sheet -> scenes -> continuity)."""
    # Validate preconditions before returning StreamingResponse so errors return proper 4xx JSON.
    await service.prepare_episode_generation(db, story_id, episode_number)
    await db.commit()

    request_payload = payload or EpisodeScriptGenerateRequest()

    async def event_generator() -> AsyncIterator[str]:
        async for event_name, data in service.stream_episode_draft_events(
            llm,
            story_id=story_id,
            episode_number=episode_number,
            payload=request_payload,
        ):
            yield _format_sse(event_name, data)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/episodes/{episode_number}/generate",
    response_model=EpisodeGenerationResponse,
)
async def generate_episode_draft_endpoint(
    story_id: uuid.UUID,
    episode_number: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    llm: Annotated[LLMProvider, Depends(get_llm_provider)],
    payload: EpisodeScriptGenerateRequest | None = None,
) -> EpisodeGenerationResponse:
    """Generate a draft script for a specific episode using the multi-call scene pipeline."""
    return await service.generate_episode_draft(
        db,
        llm,
        story_id,
        episode_number,
        payload or EpisodeScriptGenerateRequest(),
    )


@router.patch("/episodes/{episode_number}", response_model=EpisodeResponse)
async def update_episode_endpoint(
    story_id: uuid.UUID,
    episode_number: int,
    payload: EpisodeUpdateRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> EpisodeResponse:
    """Update an episode's title, scenes, or isolated Follow CTA."""
    episode = await service.update_episode(db, story_id, episode_number, payload)
    return EpisodeResponse.model_validate(episode)


@router.post(
    "/episodes/{episode_number}/continuity/validate",
    response_model=ContinuityValidateResponse,
)
async def validate_episode_continuity_endpoint(
    story_id: uuid.UUID,
    episode_number: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    llm: Annotated[LLMProvider, Depends(get_llm_provider)],
) -> ContinuityValidateResponse:
    """Re-run continuity validation for an episode against the previous episode."""
    return await service.validate_episode_continuity(
        db,
        llm,
        story_id,
        episode_number,
    )


@router.post("/episodes/{episode_number}/approve", response_model=EpisodeResponse)
async def approve_episode_script_endpoint(
    story_id: uuid.UUID,
    episode_number: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    payload: EpisodeApproveRequest | None = None,
) -> EpisodeResponse:
    """Approve or reopen an episode script draft."""
    approved = payload.approved if payload else True
    episode = await service.approve_episode_script(
        db,
        story_id,
        episode_number,
        approved=approved,
    )
    return EpisodeResponse.model_validate(episode)

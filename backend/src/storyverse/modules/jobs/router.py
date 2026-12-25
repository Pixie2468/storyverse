"""FastAPI routes for inspecting generation jobs."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from storyverse.core.pagination import PaginatedResponse
from storyverse.db.session import get_db
from storyverse.modules.jobs import service
from storyverse.modules.jobs.models import JobStatus, JobType
from storyverse.modules.jobs.schemas import JobResponse

router = APIRouter(prefix="/jobs", tags=["Jobs"])


@router.get("", response_model=PaginatedResponse[JobResponse])
async def list_jobs_endpoint(
    db: Annotated[AsyncSession, Depends(get_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    story_id: uuid.UUID | None = None,
    episode_id: uuid.UUID | None = None,
    job_type: JobType | None = None,
    status: JobStatus | None = None,
) -> PaginatedResponse[JobResponse]:
    rows, total = await service.list_jobs(
        db,
        page=page,
        page_size=page_size,
        story_id=story_id,
        episode_id=episode_id,
        job_type=job_type,
        status=status,
    )
    return PaginatedResponse.create(
        items=[JobResponse.model_validate(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{job_id}", response_model=JobResponse)
async def get_job_endpoint(
    job_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> JobResponse:
    job = await service.get_job(db, job_id)
    return JobResponse.model_validate(job)

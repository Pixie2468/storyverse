"""Database helpers for recording and querying generation jobs."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from storyverse.core.exceptions import NotFoundError
from storyverse.modules.jobs.models import GenerationJob, JobStatus, JobType


async def create_running_job(
    db: AsyncSession,
    *,
    job_type: JobType,
    provider: str | None = None,
    story_id: uuid.UUID | None = None,
    episode_id: uuid.UUID | None = None,
    production_id: uuid.UUID | None = None,
    payload: dict[str, Any] | None = None,
) -> GenerationJob:
    """Create and flush a job row in RUNNING state."""
    job = GenerationJob(
        job_type=job_type,
        status=JobStatus.RUNNING,
        progress_pct=10,
        provider=provider,
        story_id=story_id,
        episode_id=episode_id,
        production_id=production_id,
        payload=payload,
        started_at=datetime.now(UTC),
    )
    db.add(job)
    await db.flush()
    return job


async def complete_job(
    db: AsyncSession,
    job: GenerationJob,
    *,
    result: dict[str, Any] | None = None,
) -> GenerationJob:
    """Mark a generation job as COMPLETED."""
    job.status = JobStatus.COMPLETED
    job.progress_pct = 100
    job.result = result
    job.error_message = None
    job.completed_at = datetime.now(UTC)
    await db.flush()
    return job


async def fail_job(
    db: AsyncSession,
    job: GenerationJob,
    *,
    error_message: str,
) -> GenerationJob:
    """Mark a generation job as FAILED."""
    job.status = JobStatus.FAILED
    job.error_message = error_message[:2000]
    job.completed_at = datetime.now(UTC)
    await db.flush()
    return job


async def get_job(db: AsyncSession, job_id: uuid.UUID) -> GenerationJob:
    """Fetch a single generation job by ID or raise NotFoundError."""
    job = await db.get(GenerationJob, job_id)
    if job is None:
        raise NotFoundError(f"Generation job '{job_id}' not found.")
    return job


async def list_jobs(
    db: AsyncSession,
    *,
    page: int = 1,
    page_size: int = 20,
    story_id: uuid.UUID | None = None,
    episode_id: uuid.UUID | None = None,
    job_type: JobType | None = None,
    status: JobStatus | None = None,
) -> tuple[list[GenerationJob], int]:
    """Return a paginated list of generation jobs and total count."""
    filters = []
    if story_id is not None:
        filters.append(GenerationJob.story_id == story_id)
    if episode_id is not None:
        filters.append(GenerationJob.episode_id == episode_id)
    if job_type is not None:
        filters.append(GenerationJob.job_type == job_type)
    if status is not None:
        filters.append(GenerationJob.status == status)

    count_stmt = select(func.count(GenerationJob.id))
    items_stmt = (
        select(GenerationJob)
        .order_by(GenerationJob.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if filters:
        count_stmt = count_stmt.where(*filters)
        items_stmt = items_stmt.where(*filters)

    total = int((await db.execute(count_stmt)).scalar_one())
    rows = list((await db.execute(items_stmt)).scalars().all())
    return rows, total

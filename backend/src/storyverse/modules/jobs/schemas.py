"""Pydantic schemas for generation job status responses."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict

from storyverse.modules.jobs.models import JobStatus, JobType


class JobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    story_id: uuid.UUID | None
    episode_id: uuid.UUID | None
    production_id: uuid.UUID | None
    job_type: JobType
    status: JobStatus
    progress_pct: int
    provider: str | None
    external_job_id: str | None
    payload: dict[str, Any] | None
    result: dict[str, Any] | None
    error_message: str | None
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime

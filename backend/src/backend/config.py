"""Application settings loaded from environment variables."""

from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central configuration backed by .env / environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url = "postgresql+asyncpg://postgres:password@localhost:5432/postgres"

    # Ai provider
    ai_provider = ""
    ai_provider_api_key = ""
    ai_model = ""

    static_dir = ""

    @property
    def sync_database_url(self) -> str:
        """Return a psycopg2-compatible URL for SQLAlchemy / Alembic."""
        url = self.database_url
        if url.startswith("postgresql+"):
            return url.replace("postgresql+asyncpg", "postgresql", 1)
        return url


settings = Settings()

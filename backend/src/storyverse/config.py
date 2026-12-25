"""Application settings loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central configuration backed by `.env` and environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    app_name: str = "StoryVerse API"
    app_version: str = "0.1.0"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    log_level: str = "INFO"
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    )

    # Database
    database_url: str = "postgresql+asyncpg://postgres:password@localhost:5432/postgres"
    db_echo: bool = False
    auto_create_tables: bool = False

    # AI / LLM provider (LiteLLM-compatible)
    ai_provider: str = ""
    ai_provider_api_key: str = ""
    ai_model: str = ""
    ai_api_base: str = ""
    ai_temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    ai_timeout_seconds: float = Field(default=90.0, gt=0.0)
    ai_max_retries: int = Field(default=2, ge=0, le=5)

    # Local static directory
    static_dir: str = ""

    @property
    def sync_database_url(self) -> str:
        """Return a synchronous PostgreSQL URL for tools such as Alembic."""
        if self.database_url.startswith("postgresql+asyncpg://"):
            return self.database_url.replace("postgresql+asyncpg://", "postgresql://", 1)
        return self.database_url

    @property
    def resolved_llm_model(self) -> str:
        """Return a LiteLLM-formatted model string (e.g. `gemini/gemini-2.5-flash`)."""
        model = self.ai_model.strip()
        provider = self.ai_provider.strip()
        if not model:
            return ""
        if "/" in model or not provider:
            return model
        return f"{provider}/{model}"


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()


settings = get_settings()

"""Provider-agnostic LLM interface and message types."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Literal, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


@dataclass(frozen=True, slots=True)
class LLMMessage:
    """Chat message passed to an LLM provider."""

    role: Literal["system", "user", "assistant"]
    content: str


@dataclass(frozen=True, slots=True)
class LLMTextResult:
    """Normalized text completion result."""

    text: str
    model: str
    provider: str | None = None


class LLMProvider(ABC):
    """Abstract interface allowing LLM providers to be swapped without touching services."""

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Human-readable provider identifier stored in job logs."""

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Configured model identifier."""

    @abstractmethod
    async def generate_text(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> LLMTextResult:
        """Generate a free-form text completion."""

    @abstractmethod
    async def generate_structured(
        self,
        messages: list[LLMMessage],
        *,
        response_model: type[T],
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> T:
        """Generate and validate a structured response against a Pydantic model."""

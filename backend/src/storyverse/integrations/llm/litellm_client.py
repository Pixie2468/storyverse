"""LiteLLM-backed async LLM provider with structured Pydantic output validation."""

from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any, TypeVar

from pydantic import BaseModel, ValidationError

from storyverse.config import Settings, settings
from storyverse.core.exceptions import LLMConfigurationError, LLMGenerationError
from storyverse.integrations.llm.base import LLMMessage, LLMProvider, LLMTextResult

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

_CODE_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*(.*?)\s*```\s*$", re.DOTALL | re.IGNORECASE)


def extract_json_text(raw: str) -> str:
    """Extract a JSON object payload from raw LLM output (stripping markdown fences)."""
    cleaned = raw.strip()
    fence_match = _CODE_FENCE_RE.match(cleaned)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    if cleaned.startswith("{") and cleaned.endswith("}"):
        return cleaned

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        return cleaned[start : end + 1]
    return cleaned


def _extract_message_content(response: Any) -> str:
    choices = getattr(response, "choices", None)
    if not choices:
        raise LLMGenerationError("LLM returned an empty response with no choices.")

    message = getattr(choices[0], "message", None)
    content = getattr(message, "content", None)
    if isinstance(content, str) and content.strip():
        return content
    if isinstance(content, list):
        parts = [
            item.get("text", "") if isinstance(item, dict) else getattr(item, "text", "")
            for item in content
        ]
        joined = "".join(part for part in parts if isinstance(part, str)).strip()
        if joined:
            return joined

    raise LLMGenerationError("LLM returned an empty message body.")


class LiteLLMProvider(LLMProvider):
    """Async LiteLLM adapter supporting any LiteLLM-compatible provider."""

    def __init__(self, app_settings: Settings = settings) -> None:
        self._model = app_settings.resolved_llm_model
        self._provider = app_settings.ai_provider.strip() or (
            self._model.split("/", 1)[0] if "/" in self._model else "litellm"
        )
        self._api_key = app_settings.ai_provider_api_key.strip() or None
        self._api_base = app_settings.ai_api_base.strip() or None
        self._default_temperature = app_settings.ai_temperature
        self._timeout = app_settings.ai_timeout_seconds
        self._max_retries = app_settings.ai_max_retries

    @property
    def provider_name(self) -> str:
        return self._provider

    @property
    def model_name(self) -> str:
        return self._model

    def _ensure_configured(self) -> str:
        if not self._model:
            raise LLMConfigurationError(
                "LLM model is not configured. Set AI_MODEL (and optionally AI_PROVIDER "
                "and AI_PROVIDER_API_KEY) in your environment or .env file."
            )
        return self._model

    def _build_kwargs(
        self,
        *,
        model: str,
        messages: list[dict[str, str]],
        temperature: float | None,
        max_tokens: int | None,
        response_format: dict[str, object] | type[BaseModel] | None = None,
    ) -> dict[str, Any]:
        kwargs: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "timeout": self._timeout,
            "drop_params": True,
        }
        resolved_temp = self._default_temperature if temperature is None else temperature
        if resolved_temp is not None:
            kwargs["temperature"] = resolved_temp
        if max_tokens is not None:
            kwargs["max_tokens"] = max_tokens
        if self._api_key is not None:
            kwargs["api_key"] = self._api_key
        if self._api_base is not None:
            kwargs["base_url"] = self._api_base
        if response_format is not None:
            kwargs["response_format"] = response_format
        return kwargs

    async def _call_acompletion(self, kwargs: dict[str, Any]) -> Any:
        # Lazy import keeps app startup and tests fast when LiteLLM isn't invoked.
        import litellm

        max_transport_attempts = max(1, self._max_retries + 1)
        last_exc: Exception | None = None
        for attempt in range(max_transport_attempts):
            try:
                return await litellm.acompletion(**kwargs)
            except LLMGenerationError:
                raise
            except Exception as exc:
                last_exc = exc
                err_name = type(exc).__name__.lower()
                err_msg = str(exc).lower()
                is_transient = any(
                    marker in err_name or marker in err_msg
                    for marker in (
                        "timeout",
                        "serviceunavailable",
                        "ratelimit",
                        "internalservererror",
                        "503",
                        "429",
                        "500",
                        "badgateway",
                        "connectionerror",
                    )
                )
                if is_transient and attempt + 1 < max_transport_attempts:
                    wait_sec = 1.5 * (attempt + 1)
                    logger.warning(
                        "Transient LiteLLM failure (%s) on attempt %d/%d for model=%s; retrying in %.1fs",
                        type(exc).__name__,
                        attempt + 1,
                        max_transport_attempts,
                        kwargs.get("model"),
                        wait_sec,
                    )
                    await asyncio.sleep(wait_sec)
                    continue
                logger.exception("LiteLLM completion failed for model=%s", kwargs.get("model"))
                raise LLMGenerationError(
                    f"LLM provider request failed: {exc}",
                    details={"model": kwargs.get("model"), "provider": self._provider},
                ) from exc

        raise LLMGenerationError(
            f"LLM provider request failed: {last_exc}",
            details={"model": kwargs.get("model"), "provider": self._provider},
        )

    def _supports_response_schema(self, model: str) -> bool:
        try:
            import litellm

            return bool(litellm.supports_response_schema(model=model))
        except Exception:
            return False

    async def generate_text(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> LLMTextResult:
        model = self._ensure_configured()
        payload_messages = [{"role": m.role, "content": m.content} for m in messages]
        kwargs = self._build_kwargs(
            model=model,
            messages=payload_messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        response = await self._call_acompletion(kwargs)
        text = _extract_message_content(response).strip()
        return LLMTextResult(text=text, model=model, provider=self._provider)

    async def generate_structured(
        self,
        messages: list[LLMMessage],
        *,
        response_model: type[T],
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> T:
        model = self._ensure_configured()
        schema_json = json.dumps(response_model.model_json_schema(), separators=(",", ":"))
        schema_instruction = (
            "Respond with a single valid JSON object matching this JSON Schema. "
            "Do not include markdown code fences, commentary, or extra keys outside the schema.\n"
            f"{schema_json}"
        )

        conversation: list[dict[str, str]] = [
            {"role": "system", "content": schema_instruction},
            *[{"role": m.role, "content": m.content} for m in messages],
        ]
        use_strict_schema = (
            len(schema_json) <= 1500
            and not model.lower().startswith("gemini/")
            and self._supports_response_schema(model)
        )
        response_format: dict[str, object] | type[BaseModel] | None = (
            response_model if use_strict_schema else {"type": "json_object"}
        )

        attempts = self._max_retries + 1
        last_error: str = ""
        for attempt in range(attempts):
            kwargs = self._build_kwargs(
                model=model,
                messages=conversation,
                temperature=temperature,
                max_tokens=max_tokens,
                response_format=response_format,
            )
            try:
                response = await self._call_acompletion(kwargs)
            except LLMGenerationError as exc:
                msg = exc.message.lower()
                # Providers such as Gemini reject deeply nested min/max/length JSON schemas
                # in grammar-constrained mode; fall back to JSON object mode and validate locally.
                if response_format is response_model and (
                    "too many states" in msg
                    or "invalid_argument" in msg
                    or "response_schema" in msg
                    or "schema" in msg
                ):
                    logger.warning(
                        "Strict response schema rejected by %s for %s; falling back to json_object mode.",
                        model,
                        response_model.__name__,
                    )
                    response_format = {"type": "json_object"}
                    kwargs["response_format"] = response_format
                    response = await self._call_acompletion(kwargs)
                else:
                    raise
            raw_text = _extract_message_content(response)
            candidate = extract_json_text(raw_text)

            try:
                return response_model.model_validate_json(candidate)
            except ValidationError as exc:
                last_error = str(exc)
                logger.warning(
                    "Structured output validation failed for %s (attempt %d/%d): %s",
                    response_model.__name__,
                    attempt + 1,
                    attempts,
                    last_error,
                )
                if attempt + 1 < attempts:
                    conversation.append({"role": "assistant", "content": raw_text})
                    conversation.append(
                        {
                            "role": "user",
                            "content": (
                                "Your previous JSON response failed schema validation. "
                                "Fix every error and return ONLY the corrected JSON object.\n"
                                f"Validation errors:\n{last_error}"
                            ),
                        }
                    )
                    # On repair retry, fall back to json_object if strict schema failed.
                    response_format = {"type": "json_object"}

        raise LLMGenerationError(
            f"LLM output failed validation for {response_model.__name__} after {attempts} attempt(s).",
            details={"validation_error": last_error, "model": model},
        )


def get_llm_provider() -> LLMProvider:
    """FastAPI dependency returning the configured LLM provider."""
    return LiteLLMProvider(settings)

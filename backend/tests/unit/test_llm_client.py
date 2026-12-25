"""Unit tests for LiteLLMProvider JSON extraction, config guards, and retries."""

from __future__ import annotations

import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from pydantic import BaseModel, Field

from storyverse.config import Settings
from storyverse.core.exceptions import LLMConfigurationError, LLMGenerationError
from storyverse.integrations.llm.base import LLMMessage
from storyverse.integrations.llm.litellm_client import LiteLLMProvider, extract_json_text


class _SamplePayload(BaseModel):
    title: str = Field(min_length=2)
    score: int = Field(ge=1, le=10)


def _fake_response(content: str) -> SimpleNamespace:
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=content))]
    )


class TestLiteLLMProvider(unittest.IsolatedAsyncioTestCase):
    def test_extract_json_text_strips_fences_and_preamble(self) -> None:
        fenced = '```json\n{"title": "Starlight", "score": 9}\n```'
        self.assertEqual(extract_json_text(fenced), '{"title": "Starlight", "score": 9}')

        noisy = 'Sure, here is your JSON:\n{"title": "Starlight", "score": 9}\nHope that helps!'
        self.assertEqual(extract_json_text(noisy), '{"title": "Starlight", "score": 9}')

    async def test_raises_configuration_error_without_model(self) -> None:
        cfg = Settings(_env_file=None, ai_provider="", ai_model="")
        provider = LiteLLMProvider(cfg)
        with self.assertRaises(LLMConfigurationError):
            await provider.generate_text([LLMMessage(role="user", content="hello")])

    async def test_generate_structured_retries_after_validation_error(self) -> None:
        cfg = Settings(
            _env_file=None,
            ai_provider="gemini",
            ai_model="gemini-2.5-flash",
            ai_max_retries=1,
        )
        provider = LiteLLMProvider(cfg)

        first = _fake_response('{"title": "X", "score": 99}')
        second = _fake_response(json.dumps({"title": "Hidden Atlas", "score": 8}))
        mock_call = AsyncMock(side_effect=[first, second])

        with (
            patch.object(provider, "_supports_response_schema", return_value=True),
            patch.object(provider, "_call_acompletion", mock_call),
        ):
            result = await provider.generate_structured(
                [LLMMessage(role="user", content="Score this idea.")],
                response_model=_SamplePayload,
            )

        self.assertEqual(result.title, "Hidden Atlas")
        self.assertEqual(result.score, 8)
        self.assertEqual(mock_call.await_count, 2)

    async def test_generate_structured_fails_after_exhausting_retries(self) -> None:
        cfg = Settings(
            _env_file=None,
            ai_provider="openai",
            ai_model="gpt-4o-mini",
            ai_max_retries=1,
        )
        provider = LiteLLMProvider(cfg)
        mock_call = AsyncMock(return_value=_fake_response("not json at all"))

        with (
            patch.object(provider, "_supports_response_schema", return_value=False),
            patch.object(provider, "_call_acompletion", mock_call),
        ):
            with self.assertRaises(LLMGenerationError):
                await provider.generate_structured(
                    [LLMMessage(role="user", content="Return json.")],
                    response_model=_SamplePayload,
                )

        self.assertEqual(mock_call.await_count, 2)


if __name__ == "__main__":
    unittest.main()

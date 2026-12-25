"""Unit tests for continuity CTA isolation and full story->draft HTTP workflow."""

from __future__ import annotations

import unittest
import uuid
from datetime import UTC, datetime
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel
from sqlalchemy.sql import Select

from storyverse.db.session import get_db
from storyverse.integrations.llm.base import LLMMessage, LLMProvider, LLMTextResult
from storyverse.integrations.llm.litellm_client import get_llm_provider
from storyverse.main import create_app
from storyverse.modules.jobs.models import GenerationJob
from storyverse.modules.scripts import service as scripts_service
from storyverse.modules.scripts.continuity import (
    build_continuity_context,
    build_validation_snapshot,
    format_scenes_as_script_text,
)
from storyverse.modules.scripts.models import Episode, EpisodeStatus
from storyverse.modules.scripts.schemas import (
    CharacterStateSnapshot,
    ContinuityCheckResult,
    ContinuityState,
    DialogueLine,
    GeneratedEpisodeBeatSheet,
    GeneratedEpisodeFinalize,
    GeneratedOutline,
    GeneratedSingleScene,
    SceneBeat,
    ScriptScene,
)
from storyverse.modules.stories.models import Story, StoryFormat, StoryStatus
from storyverse.modules.stories.schemas import (
    GeneratedPromptEnhancement,
    GeneratedStoryIdea,
)

T = TypeVar("T", bound=BaseModel)

CTA_SENTINEL = "UNIQUE_FOLLOW_CTA_SENTINEL_9911"


class _FakeLLM(LLMProvider):
    def __init__(self) -> None:
        self.calls: list[tuple[str, list[LLMMessage]]] = []

    @property
    def provider_name(self) -> str:
        return "fake-llm"

    @property
    def model_name(self) -> str:
        return "fake/model-v1"

    async def generate_text(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> LLMTextResult:
        self.calls.append(("text", messages))
        return LLMTextResult(text="ok", model=self.model_name, provider=self.provider_name)

    async def generate_structured(
        self,
        messages: list[LLMMessage],
        *,
        response_model: type[T],
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> T:
        self.calls.append((response_model.__name__, messages))

        if response_model is GeneratedStoryIdea:
            return GeneratedStoryIdea(
                title="Stars of Brass",
                idea="An apprentice cartographer discovers the royal observatory's brass stars have begun drifting.",
                logline="A young mapmaker races to decode a living constellation before the eclipse.",
                visual_hook="A brass dome splits open as constellations slide across the sky.",
            )  # type: ignore[return-value]

        if response_model is GeneratedPromptEnhancement:
            return GeneratedPromptEnhancement(
                enhanced_prompt=(
                    "When apprentice cartographer Mira notices the royal observatory's stars drifting off-chart, "
                    "she forms an uneasy pact with her rival Elian to decode the hidden map before dawn."
                ),
                title_suggestion="The Moving Constellation",
                improvements=[
                    "Clarified protagonist and rival dynamic.",
                    "Added ticking-clock dawn stakes.",
                ],
            )  # type: ignore[return-value]

        if response_model is GeneratedOutline:
            return GeneratedOutline(
                synopsis="Mira and Elian decode a shifting star map beneath the observatory before the kingdom falls dark.",
                main_plots=["Uncover why the stars are moving and restore the celestial anchor."],
                sub_plots=["Elian hides his father's torn journal pages."],
                character_arcs=[
                    {"name": "Mira", "arc": "Grows from cautious apprentice to decisive navigator."},
                    {"name": "Elian", "arc": "Chooses honesty over protecting family secrecy."},
                ],
                episode_plans=[
                    {
                        "episode_number": 1,
                        "title": "The Drifting Dome",
                        "summary": "Mira discovers the moving stars and catches Elian altering the chart.",
                        "cliffhanger_or_ending": "A hidden brass hatch opens beneath the telescope floor.",
                    },
                    {
                        "episode_number": 2,
                        "title": "Below the Lens",
                        "summary": "Mira and Elian descend into the vault beneath the telescope.",
                        "cliffhanger_or_ending": "They find a second star clock counting backward.",
                    },
                ],
            )  # type: ignore[return-value]

        if response_model is GeneratedEpisodeBeatSheet:
            user_prompt = messages[1].content
            is_ep_1 = "Break Episode 1 of" in user_prompt
            if is_ep_1:
                return GeneratedEpisodeBeatSheet(
                    title="The Drifting Dome",
                    beats=[
                        SceneBeat(
                            scene_number=1,
                            title="Brass Sky",
                            slugline="INT. ROYAL OBSERVATORY — NIGHT",
                            target_duration_seconds=60,
                            beat_summary="Mira catches the brass stars drifting off chart.",
                            characters_present=["Mira", "Elian"],
                            opening_connection="Establishes the midnight observatory.",
                            ending_hook="Elian steps out of the shadows with a warning.",
                        ),
                        SceneBeat(
                            scene_number=2,
                            title="Hidden Hatch",
                            slugline="INT. ROYAL OBSERVATORY — CONTINUOUS",
                            target_duration_seconds=60,
                            beat_summary="Mira confronts Elian until a hatch opens below the lens.",
                            characters_present=["Mira", "Elian"],
                            opening_connection="Picks up immediately from Elian's warning.",
                            ending_hook="Lantern light spills down iron stairs.",
                        ),
                    ],
                )  # type: ignore[return-value]
            return GeneratedEpisodeBeatSheet(
                title="Below the Lens",
                beats=[
                    SceneBeat(
                        scene_number=1,
                        title="Iron Descent",
                        slugline="INT. OBSERVATORY VAULT — CONTINUOUS",
                        target_duration_seconds=60,
                        beat_summary="Mira and Elian climb down into the hidden vault.",
                        characters_present=["Mira", "Elian"],
                        opening_connection="Resumes at the open hatch from Episode 1.",
                        ending_hook="A faint ticking echoes below.",
                    ),
                    SceneBeat(
                        scene_number=2,
                        title="Second Star Clock",
                        slugline="INT. VAULT CHAMBER — CONTINUOUS",
                        target_duration_seconds=60,
                        beat_summary="They discover a second celestial clock running backward.",
                        characters_present=["Mira", "Elian"],
                        opening_connection="Follows the ticking sound deeper into the chamber.",
                        ending_hook="The clock chimes once.",
                    ),
                ],
            )  # type: ignore[return-value]

        if response_model is GeneratedSingleScene:
            user_prompt = messages[1].content
            is_scene_1 = "Now write ONLY Scene 1 of" in user_prompt or "Scene 1:" in user_prompt
            scene_num = 1 if is_scene_1 else 2
            filler_line = (
                "The brass ring shifted another three degrees while the city slept below us, "
                "and every chart my father left behind warned this exact night would arrive "
                "before the eclipse cleared the ridge."
            )
            action_text = (
                "Lantern light flickers across brass gears, dust motes hanging still in the cold "
                "observatory air as rain taps faintly against the cracked skylight."
            )
            if "The Drifting Dome" in user_prompt:
                return GeneratedSingleScene(
                    scene=ScriptScene(
                        scene_number=scene_num,
                        title="Brass Sky" if scene_num == 1 else "Hidden Hatch",
                        slugline="INT. ROYAL OBSERVATORY — NIGHT",
                        estimated_duration_seconds=60,
                        action_opening=action_text,
                        dialogue=[
                            DialogueLine(speaker="Mira", line=filler_line),
                            DialogueLine(speaker="Elian", line=filler_line),
                            DialogueLine(speaker="Mira", line=filler_line),
                        ],
                        action_closing="A brass hatch clicks open beneath the central lens.",
                    ),
                    scene_end_summary="Mira and Elian witness the brass hatch opening.",
                )  # type: ignore[return-value]
            return GeneratedSingleScene(
                scene=ScriptScene(
                    scene_number=scene_num,
                    title="Iron Descent" if scene_num == 1 else "Second Star Clock",
                    slugline="INT. OBSERVATORY VAULT — CONTINUOUS",
                    estimated_duration_seconds=60,
                    action_opening=action_text,
                    dialogue=[
                        DialogueLine(speaker="Mira", line=filler_line),
                        DialogueLine(speaker="Elian", line=filler_line),
                        DialogueLine(speaker="Mira", line=filler_line),
                    ],
                    action_closing="Below them, a second star clock ticks backward.",
                ),
                scene_end_summary="They reach the backward-running star clock chamber.",
            )  # type: ignore[return-value]

        if response_model is GeneratedEpisodeFinalize:
            user_prompt = messages[1].content
            is_ep_1 = "Episode 1 of" in user_prompt
            if is_ep_1:
                return GeneratedEpisodeFinalize(
                    continuity_state=ContinuityState(
                        ending_location="Royal Observatory central floor",
                        time_of_day="Midnight",
                        character_states=[
                            CharacterStateSnapshot(
                                name="Mira",
                                location="Edge of open brass hatch",
                                emotional_state="Startled and determined",
                            )
                        ],
                        open_threads=["Where does the brass hatch lead?"],
                        key_props=["Torn star chart", "Brass astrolabe"],
                        last_scene_summary="Mira and Elian witness the brass hatch opening under the telescope.",
                        closing_beat="Lantern light spills down iron stairs below the hatch.",
                    ),
                    continuity_check=ContinuityCheckResult(
                        valid=True,
                        notes="Opening episode baseline established.",
                        issues=[],
                    ),
                    suggested_follow_cta="Follow for Episode 2 next week!",
                )  # type: ignore[return-value]
            return GeneratedEpisodeFinalize(
                continuity_state=ContinuityState(
                    ending_location="Observatory Vault chamber",
                    time_of_day="Past midnight",
                    character_states=[
                        CharacterStateSnapshot(
                            name="Mira",
                            location="Vault platform",
                            emotional_state="Awestruck",
                        )
                    ],
                    open_threads=["Who built the backward star clock?"],
                    key_props=["Torn star chart", "Brass astrolabe"],
                    last_scene_summary="Mira and Elian descend from the hatch into a hidden clock vault.",
                    closing_beat="The backward clock chimes once.",
                ),
                continuity_check=ContinuityCheckResult(
                    valid=True,
                    notes="Resumes directly at the open brass hatch after midnight.",
                    issues=[],
                ),
                suggested_follow_cta=None,
            )  # type: ignore[return-value]

        if response_model is ContinuityCheckResult:
            return ContinuityCheckResult(
                valid=True,
                notes="Location, props, and midnight timeline match Episode 1 ending.",
                issues=[],
            )  # type: ignore[return-value]

        raise AssertionError(f"Unexpected response_model: {response_model}")


class _ScalarResult:
    def __init__(self, values: list[Any]) -> None:
        self._values = values

    def scalar_one(self) -> Any:
        assert len(self._values) == 1
        return self._values[0]

    def scalar_one_or_none(self) -> Any:
        return self._values[0] if self._values else None

    def scalars(self) -> _ScalarResult:
        return self

    def all(self) -> list[Any]:
        return list(self._values)


class _InMemoryAsyncSession:
    """Minimal AsyncSession double sufficient to exercise service & router logic end-to-end."""

    def __init__(self) -> None:
        self.stories: dict[uuid.UUID, Story] = {}
        self.episodes: dict[uuid.UUID, Episode] = {}
        self.jobs: dict[uuid.UUID, GenerationJob] = {}
        self.committed = 0

    def _store_for(self, obj: Any) -> dict[uuid.UUID, Any]:
        if isinstance(obj, Story):
            return self.stories
        if isinstance(obj, Episode):
            return self.episodes
        if isinstance(obj, GenerationJob):
            return self.jobs
        raise AssertionError(f"Unsupported model: {type(obj)}")

    def add(self, obj: Any) -> None:
        now = datetime.now(UTC)
        if getattr(obj, "id", None) is None:
            obj.id = uuid.uuid4()
        if getattr(obj, "created_at", None) is None:
            obj.created_at = now
        if getattr(obj, "updated_at", None) is None:
            obj.updated_at = now
        self._store_for(obj)[obj.id] = obj

    async def get(self, model: type[Any], key: uuid.UUID) -> Any | None:
        if model is Story:
            return self.stories.get(key)
        if model is Episode:
            return self.episodes.get(key)
        if model is GenerationJob:
            return self.jobs.get(key)
        return None

    async def delete(self, obj: Any) -> None:
        store = self._store_for(obj)
        store.pop(obj.id, None)
        if isinstance(obj, Story):
            self.episodes = {k: v for k, v in self.episodes.items() if v.story_id != obj.id}
            self.jobs = {k: v for k, v in self.jobs.items() if v.story_id != obj.id}

    async def flush(self) -> None:
        now = datetime.now(UTC)
        for story in self.stories.values():
            story.updated_at = now
            story.episodes = sorted(
                [ep for ep in self.episodes.values() if ep.story_id == story.id],
                key=lambda ep: ep.episode_number,
            )
        for ep in self.episodes.values():
            ep.updated_at = now
        for job in self.jobs.values():
            job.updated_at = now

    async def refresh(self, _obj: Any) -> None:
        await self.flush()

    async def commit(self) -> None:
        await self.flush()
        self.committed += 1

    async def rollback(self) -> None:
        return None

    async def execute(self, stmt: Select[Any]) -> _ScalarResult:
        await self.flush()
        entity = stmt.column_descriptions[0]["entity"]
        sql_text = str(stmt)
        params = stmt.compile().params

        if "count(" in sql_text.lower():
            if "FROM stories" in sql_text:
                return _ScalarResult([len(self.stories)])
            if "FROM generation_jobs" in sql_text:
                return _ScalarResult([len(self.jobs)])
            return _ScalarResult([0])

        if entity is Story:
            rows = list(self.stories.values())
            for k, v in params.items():
                if k.startswith("id_"):
                    rows = [r for r in rows if r.id == v]
            rows.sort(key=lambda r: r.updated_at, reverse=True)
            return _ScalarResult(rows)

        if entity is Episode:
            rows = list(self.episodes.values())
            for k, v in params.items():
                if k.startswith("story_id_"):
                    rows = [r for r in rows if r.story_id == v]
                elif k.startswith("episode_number_"):
                    rows = [r for r in rows if r.episode_number == v]
            rows.sort(key=lambda r: r.episode_number)
            return _ScalarResult(rows)

        if entity is GenerationJob:
            rows = list(self.jobs.values())
            for k, v in params.items():
                if k.startswith("story_id_"):
                    rows = [r for r in rows if r.story_id == v]
            rows.sort(key=lambda r: r.created_at, reverse=True)
            return _ScalarResult(rows)

        raise AssertionError(f"Unhandled query: {sql_text}")


class TestContinuityIsolation(unittest.TestCase):
    def test_continuity_context_never_includes_follow_cta(self) -> None:
        ep1 = Episode(
            id=uuid.uuid4(),
            story_id=uuid.uuid4(),
            episode_number=1,
            title="The Drifting Dome",
            script_text=f"Scene text {CTA_SENTINEL}",
            script_scenes=[
                {
                    "scene_number": 1,
                    "title": "Brass Sky",
                    "slugline": "INT. OBSERVATORY — NIGHT",
                    "action_opening": "Mira peers through the lens.",
                    "dialogue": [{"speaker": "MIRA", "line": "The stars moved."}],
                    "action_closing": "A hatch clicks open.",
                }
            ],
            follow_cta=CTA_SENTINEL,
            continuity_state={"ending_location": "Observatory floor"},
            target_duration_seconds=120,
            status=EpisodeStatus.SCRIPT_GENERATED,
        )
        context = build_continuity_context(ep1)
        self.assertIn("Observatory floor", context)
        self.assertNotIn(CTA_SENTINEL, context)

        ep2 = Episode(
            id=uuid.uuid4(),
            story_id=ep1.story_id,
            episode_number=2,
            title="Below the Lens",
            script_scenes=[
                {
                    "scene_number": 1,
                    "title": "Vault",
                    "slugline": "INT. VAULT — CONTINUOUS",
                    "action_opening": "Mira descends the iron stairs.",
                    "dialogue": [],
                    "action_closing": "A clock ticks backward.",
                }
            ],
            follow_cta=f"{CTA_SENTINEL}_EP2",
            target_duration_seconds=120,
            status=EpisodeStatus.SCRIPT_GENERATED,
        )
        snapshot = build_validation_snapshot(previous_episode=ep1, current_episode=ep2)
        self.assertNotIn(CTA_SENTINEL, str(snapshot))

    def test_format_scenes_as_script_text_renders_clean_screenplay(self) -> None:
        scenes = [
            ScriptScene(
                scene_number=1,
                title="Opening",
                slugline="ext. harbor — dusk",
                estimated_duration_seconds=60,
                action_opening="Fog rolls across the stone pier.",
                dialogue=[
                    DialogueLine(speaker="Mira", line="We leave now.", direction="whispering")
                ],
                action_closing="The boat drifts into mist.",
            )
        ]
        text = format_scenes_as_script_text(scenes)
        self.assertIn("SCENE 01 — OPENING", text)
        self.assertIn("EXT. HARBOR — DUSK", text)
        self.assertIn("MIRA (whispering)", text)
        self.assertIn("We leave now.", text)


class TestDraftWorkflowEndToEnd(unittest.IsolatedAsyncioTestCase):
    async def test_story_to_approved_draft_pipeline(self) -> None:
        app = create_app()
        fake_db = _InMemoryAsyncSession()
        fake_llm = _FakeLLM()

        async def override_db():
            yield fake_db

        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[get_llm_provider] = lambda: fake_llm

        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Health check
            health = await client.get("/health")
            self.assertEqual(health.status_code, 200)
            self.assertEqual(health.json()["status"], "ok")

            # 2. Generate idea from keyword
            idea_res = await client.post(
                "/api/v1/stories/ideas/generate",
                json={"keyword": "brass stars", "genre": "Fantasy", "format": "episodic"},
            )
            self.assertEqual(idea_res.status_code, 200)
            self.assertEqual(idea_res.json()["title"], "Stars of Brass")

            # 3. Create story draft
            create_res = await client.post(
                "/api/v1/stories",
                json={
                    "seed_keyword": "brass stars",
                    "user_prompt": "A young cartographer notices the stars are moving.",
                    "genre": "Fantasy",
                    "format": "episodic",
                    "episode_count": 2,
                    "duration_preset": "1-3 min",
                    "language": "English",
                },
            )
            self.assertEqual(create_res.status_code, 201)
            story_id = create_res.json()["id"]
            self.assertEqual(create_res.json()["status"], StoryStatus.DRAFT.value)
            self.assertEqual(create_res.json()["target_duration_seconds"], 120)

            # 4. Enhance and persist prompt
            enhance_res = await client.post(f"/api/v1/stories/{story_id}/enhance-prompt")
            self.assertEqual(enhance_res.status_code, 200)
            self.assertIn("Mira", enhance_res.json()["enhanced_prompt"])

            # 5. Cannot generate script draft before outline is approved
            blocked_res = await client.post(f"/api/v1/stories/{story_id}/episodes/1/generate")
            self.assertEqual(blocked_res.status_code, 409)
            self.assertEqual(blocked_res.json()["error"]["code"], "invalid_state_transition")

            # 6. Generate outline -> outline_pending_approval & episode placeholders created
            outline_res = await client.post(f"/api/v1/stories/{story_id}/outline/generate")
            self.assertEqual(outline_res.status_code, 200)
            self.assertEqual(outline_res.json()["status"], StoryStatus.OUTLINE_PENDING_APPROVAL.value)
            self.assertEqual(len(outline_res.json()["episode_plans"]), 2)

            # 7. Edit outline then approve
            edit_outline = await client.patch(
                f"/api/v1/stories/{story_id}/outline",
                json={"sub_plots": ["Elian hides his father's torn journal."]},
            )
            self.assertEqual(edit_outline.status_code, 200)
            self.assertIsNone(edit_outline.json()["outline_approved_at"])

            approve_outline = await client.post(f"/api/v1/stories/{story_id}/outline/approve")
            self.assertEqual(approve_outline.status_code, 200)
            self.assertEqual(approve_outline.json()["status"], StoryStatus.OUTLINE_APPROVED.value)
            self.assertIsNotNone(approve_outline.json()["outline_approved_at"])

            # 8. Cannot generate Episode 2 before Episode 1
            skip_ep = await client.post(f"/api/v1/stories/{story_id}/episodes/2/generate")
            self.assertEqual(skip_ep.status_code, 409)

            # 9. Generate Episode 1 draft with optional CTA suggestion
            ep1_gen = await client.post(
                f"/api/v1/stories/{story_id}/episodes/1/generate",
                json={"include_follow_cta_suggestion": True},
            )
            self.assertEqual(ep1_gen.status_code, 200)
            ep1_body = ep1_gen.json()["episode"]
            self.assertEqual(ep1_body["status"], EpisodeStatus.SCRIPT_GENERATED.value)
            self.assertTrue(ep1_body["follow_cta_enabled"])
            self.assertNotIn("Follow for Episode 2", ep1_body["script_text"])

            # 10. Set custom Follow CTA sentinel & approve Episode 1
            ep1_cta = await client.patch(
                f"/api/v1/stories/{story_id}/episodes/1",
                json={"follow_cta": CTA_SENTINEL},
            )
            self.assertEqual(ep1_cta.status_code, 200)

            ep1_app = await client.post(f"/api/v1/stories/{story_id}/episodes/1/approve")
            self.assertEqual(ep1_app.status_code, 200)
            self.assertEqual(ep1_app.json()["status"], EpisodeStatus.SCRIPT_APPROVED.value)

            # Updating CTA alone keeps approval intact!
            ep1_cta_again = await client.patch(
                f"/api/v1/stories/{story_id}/episodes/1",
                json={"follow_cta": f"{CTA_SENTINEL}_V2"},
            )
            self.assertEqual(ep1_cta_again.status_code, 200)
            self.assertEqual(ep1_cta_again.json()["status"], EpisodeStatus.SCRIPT_APPROVED.value)

            # 11. Generate Episode 2 draft via SSE and prove Episode 1 CTA NEVER leaked!
            from contextlib import asynccontextmanager
            from unittest.mock import patch

            @asynccontextmanager
            async def fake_session_cm():
                yield fake_db

            with patch.object(scripts_service, "AsyncSessionLocal", fake_session_cm):
                ep2_stream = await client.post(
                    f"/api/v1/stories/{story_id}/episodes/2/generate/stream"
                )
            self.assertEqual(ep2_stream.status_code, 200)
            self.assertIn("text/event-stream", ep2_stream.headers["content-type"])
            stream_text = ep2_stream.text
            self.assertIn("event: started", stream_text)
            self.assertIn("event: plan", stream_text)
            self.assertIn("event: scene", stream_text)
            self.assertIn("event: complete", stream_text)
            self.assertEqual(stream_text.count("event: scene"), 2)

            ep2_calls = [
                call
                for call in fake_llm.calls
                if call[0]
                in {"GeneratedEpisodeBeatSheet", "GeneratedSingleScene", "GeneratedEpisodeFinalize"}
                and "Below the Lens" in "\n".join(m.content for m in call[1])
                or (
                    call[0] == "GeneratedEpisodeBeatSheet"
                    and "Break Episode 2 of" in "\n".join(m.content for m in call[1])
                )
            ]
            self.assertTrue(len(ep2_calls) >= 3)
            for _model_name, msgs in ep2_calls:
                joined = "\n".join(m.content for m in msgs)
                self.assertNotIn(CTA_SENTINEL, joined)
            beat_sheet_prompt = "\n".join(m.content for m in ep2_calls[0][1])
            self.assertIn("Royal Observatory central floor", beat_sheet_prompt)

            # 12. Re-validate Episode 2 continuity and confirm CTA sentinel excluded
            val_res = await client.post(
                f"/api/v1/stories/{story_id}/episodes/2/continuity/validate"
            )
            self.assertEqual(val_res.status_code, 200)
            self.assertTrue(val_res.json()["valid"])
            val_prompt = "\n".join(m.content for m in fake_llm.calls[-1][1])
            self.assertNotIn(CTA_SENTINEL, val_prompt)

            # 13. Approve Episode 2 -> story rolls up to script_approved!
            ep2_app = await client.post(f"/api/v1/stories/{story_id}/episodes/2/approve")
            self.assertEqual(ep2_app.status_code, 200)
            story_after = await client.get(f"/api/v1/stories/{story_id}")
            self.assertEqual(story_after.status_code, 200)
            self.assertEqual(story_after.json()["status"], StoryStatus.SCRIPT_APPROVED.value)

            # 14. Inspect recorded jobs
            jobs_res = await client.get("/api/v1/jobs")
            self.assertEqual(jobs_res.status_code, 200)
            self.assertGreaterEqual(jobs_res.json()["total"], 6)
            self.assertTrue(
                all(item["status"] == "completed" for item in jobs_res.json()["items"])
            )

            # 15. Verify list_stories & delete_story
            list_res = await client.get("/api/v1/stories")
            self.assertEqual(list_res.status_code, 200)
            self.assertEqual(list_res.json()["total"], 1)

            del_res = await client.delete(f"/api/v1/stories/{story_id}")
            self.assertEqual(del_res.status_code, 204)
            get_missing = await client.get(f"/api/v1/stories/{story_id}")
            self.assertEqual(get_missing.status_code, 404)


if __name__ == "__main__":
    unittest.main()

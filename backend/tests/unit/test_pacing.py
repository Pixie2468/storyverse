"""Unit tests for screenplay duration pacing math and scene budgets."""

from __future__ import annotations

import unittest

from storyverse.modules.scripts.pacing import (
    count_dialogue_words,
    estimate_scene_duration_seconds,
    plan_episode_pacing,
    scene_needs_expansion,
)
from storyverse.modules.scripts.schemas import DialogueLine, ScriptScene


class TestPacingMath(unittest.TestCase):
    def test_plan_episode_pacing_scales_scene_count_with_duration(self) -> None:
        short = plan_episode_pacing(120)   # 2 min
        med = plan_episode_pacing(240)     # 4 min
        long_ep = plan_episode_pacing(600) # 10 min

        self.assertEqual(short.scene_count, 2)
        self.assertGreater(med.scene_count, short.scene_count)
        self.assertGreaterEqual(long_ep.scene_count, 10)
        self.assertEqual(
            sum(b.target_duration_seconds for b in long_ep.scenes),
            600,
        )
        self.assertGreaterEqual(long_ep.total_target_dialogue_words, 950)

    def test_scene_needs_expansion_flags_short_scene(self) -> None:
        budget = plan_episode_pacing(600).scenes[0]
        tiny = ScriptScene(
            scene_number=1,
            title="Too Brief",
            slugline="INT. ROOM — NIGHT",
            estimated_duration_seconds=60,  # LLM lied!
            action_opening="Mira walks in.",
            dialogue=[DialogueLine(speaker="Mira", line="We must leave now.")],
            action_closing="She leaves.",
        )
        self.assertLess(count_dialogue_words(tiny), budget.min_dialogue_words)
        self.assertLess(estimate_scene_duration_seconds(tiny), 20)
        self.assertTrue(scene_needs_expansion(tiny, budget))

    def test_scene_meets_budget_when_dialogue_and_action_are_full(self) -> None:
        budget = plan_episode_pacing(600).scenes[0]
        # ~100 spoken words across 6 turns + rich action lines
        full_dialogue = [
            DialogueLine(
                speaker="Mira" if i % 2 == 0 else "Elian",
                line=(
                    "Look closely at the brass dial before the eclipse swallows the harbor; "
                    "every tooth shifted three degrees since midnight and nobody wants to admit why."
                ),
            )
            for i in range(6)
        ]
        action = " ".join(["Shadow sweeps across the observatory glass and brass gears."] * 4)
        rich = ScriptScene(
            scene_number=1,
            title="Full Beat",
            slugline="INT. OBSERVATORY — NIGHT",
            estimated_duration_seconds=55,
            action_opening=action,
            dialogue=full_dialogue,
            action_closing=action,
        )
        self.assertFalse(scene_needs_expansion(rich, budget))
        self.assertGreaterEqual(estimate_scene_duration_seconds(rich), 45)


if __name__ == "__main__":
    unittest.main()

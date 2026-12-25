"""Continuity ledger helpers and strict Follow CTA isolation.

CRITICAL INVARIANT:
`follow_cta` MUST NEVER appear in continuity snapshots, formatted script text,
or LLM prompts passed into Episode N+1 or continuity validation.
"""

from __future__ import annotations

import json
from typing import Any

from storyverse.modules.scripts.models import Episode
from storyverse.modules.scripts.schemas import ScriptScene


def format_scenes_as_script_text(scenes: list[ScriptScene]) -> str:
    """Render structured scenes deterministically into clean screenplay-style text.

    Deliberately accepts only `scenes` so `follow_cta` can never leak into `script_text`.
    """
    blocks: list[str] = []
    for scene in scenes:
        lines: list[str] = [
            f"SCENE {scene.scene_number:02d} — {scene.title.upper()}",
            scene.slugline.upper(),
            f"[EST. {scene.estimated_duration_seconds}s]",
            "",
            scene.action_opening.strip(),
        ]
        if scene.dialogue:
            lines.append("")
            for entry in scene.dialogue:
                speaker = entry.speaker.strip().upper()
                if entry.direction and entry.direction.strip():
                    lines.append(f"{speaker} ({entry.direction.strip()})")
                else:
                    lines.append(speaker)
                lines.append(entry.line.strip())
                lines.append("")
        else:
            lines.append("")
        lines.append(scene.action_closing.strip())
        blocks.append("\n".join(lines).strip())
    return "\n\n---\n\n".join(blocks)


def _summarize_final_scene(raw_scenes: list[dict[str, Any]] | None) -> dict[str, Any] | None:
    if not raw_scenes:
        return None
    last = raw_scenes[-1]
    dialogue_tail = last.get("dialogue") or []
    return {
        "scene_number": last.get("scene_number"),
        "title": last.get("title"),
        "slugline": last.get("slugline"),
        "action_opening": last.get("action_opening"),
        "dialogue_tail": dialogue_tail[-4:] if isinstance(dialogue_tail, list) else [],
        "action_closing": last.get("action_closing"),
    }


def _summarize_opening_scene(raw_scenes: list[dict[str, Any]] | None) -> dict[str, Any] | None:
    if not raw_scenes:
        return None
    first = raw_scenes[0]
    dialogue_head = first.get("dialogue") or []
    return {
        "scene_number": first.get("scene_number"),
        "title": first.get("title"),
        "slugline": first.get("slugline"),
        "action_opening": first.get("action_opening"),
        "dialogue_head": dialogue_head[:4] if isinstance(dialogue_head, list) else [],
        "action_closing": first.get("action_closing"),
    }


def build_continuity_payload(previous_episode: Episode) -> dict[str, Any]:
    """Extract only narrative continuity fields from Episode N-1 (never `follow_cta`)."""
    payload: dict[str, Any] = {
        "episode_number": previous_episode.episode_number,
        "title": previous_episode.title,
        "continuity_state": previous_episode.continuity_state,
        "previous_ending_scene": _summarize_final_scene(previous_episode.script_scenes),
    }
    return payload


def build_continuity_context(previous_episode: Episode | None) -> str:
    """Format Episode N-1 narrative state for LLM prompts, strictly excluding Follow CTA."""
    if previous_episode is None:
        return "This is Episode 1 (the opening episode). No previous episode context exists."

    payload = build_continuity_payload(previous_episode)
    return (
        "Previous episode narrative handoff (Follow CTA intentionally excluded):\n"
        f"{json.dumps(payload, indent=2, ensure_ascii=False)}"
    )


def build_validation_snapshot(
    *,
    previous_episode: Episode,
    current_episode: Episode,
) -> dict[str, Any]:
    """Build sanitized previous-ending vs current-opening snapshot for continuity validation."""
    return {
        "previous_episode": build_continuity_payload(previous_episode),
        "current_episode": {
            "episode_number": current_episode.episode_number,
            "title": current_episode.title,
            "opening_scene": _summarize_opening_scene(current_episode.script_scenes),
        },
    }

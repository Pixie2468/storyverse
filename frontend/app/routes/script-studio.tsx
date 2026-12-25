import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/script-studio";
import { PageHeader } from "~/components/app-shell";
import {
  IconArrowRight,
  IconCheck,
  IconCheckCircle,
  IconDownload,
  IconPlus,
} from "~/components/icons";
import { Modal } from "~/components/modal";
import { useStoryVerse } from "~/context/storyverse-context";
import {
  approveEpisodeApi,
  approveOutlineApi,
  formatMmSs,
  generateOutline,
  mapBackendEpisodeToFrontend,
  mapBackendSceneToFrontend,
  mapFrontendScenesToBackend,
  streamEpisodeDraftApi,
  updateEpisodeApi,
  updateOutlineApi,
  validateEpisodeContinuityApi,
} from "~/utils/api";
import { exportScriptFile } from "~/utils/export";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Script Studio — Story Verse" },
    {
      name: "description",
      content: "Review outlines, refine dialogue, verify episodic continuity, and export scripts.",
    },
  ];
}

type ToolTab = "synopsis" | "plots" | "arcs" | "continuity";

const COPILOT_REFINEMENTS = [
  {
    id: "tension",
    label: "Build more tension before the reveal.",
    patch:
      " Silence stretches a beat too long — the lanterns flicker once before the stars snap into alignment.",
  },
  {
    id: "mira-choice",
    label: "Give Mira a stronger emotional choice.",
    patch:
      " Her fingers tremble above the wax seal; tearing it means erasing her father's final warning forever.",
  },
  {
    id: "elian-concise",
    label: "Keep Elian's dialogue concise.",
    patch: "TRIM_ELIAN",
  },
];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export default function ScriptStudio() {
  const {
    projects,
    activeProject,
    setActiveProjectId,
    refreshBackendProject,
    updateOutline,
    updateEpisode,
    addSceneToEpisode,
    notify,
  } = useStoryVerse();

  const [selectedEpIndex, setSelectedEpIndex] = useState(0);
  const [selectedSceneIndex, setSelectedSceneIndex] = useState(0);
  const [activeTool, setActiveTool] = useState<ToolTab>("continuity");
  const [isEditingScene, setIsEditingScene] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [appliedRefinements, setAppliedRefinements] = useState<string[]>([]);
  const [showSuggestionsModal, setShowSuggestionsModal] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Per-episode SSE streaming progress state (strictly one episode at a time).
  const [streamingEpNumber, setStreamingEpNumber] = useState<number | null>(null);
  const [streamPhaseMessage, setStreamPhaseMessage] = useState<string>("");
  const [streamScenesDone, setStreamScenesDone] = useState<number>(0);
  const [streamTotalScenes, setStreamTotalScenes] = useState<number>(0);
  const [streamAccumulatedSec, setStreamAccumulatedSec] = useState<number>(0);
  const [streamTargetSec, setStreamTargetSec] = useState<number>(0);
  const [streamDialogueWords, setStreamDialogueWords] = useState<number>(0);
  const streamAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const isBackendProject = Boolean(activeProject.backendId);
  const isSingleStory = activeProject.format === "single";

  const safeEpIndex = Math.min(
    selectedEpIndex,
    Math.max(0, activeProject.episodes.length - 1),
  );
  const activeEpisode = activeProject.episodes[safeEpIndex];

  const safeSceneIndex = Math.min(
    selectedSceneIndex,
    Math.max(0, (activeEpisode?.scenes.length ?? 1) - 1),
  );
  const activeScene = activeEpisode?.scenes[safeSceneIndex];

  const isApproved = activeEpisode?.status === "approved";

  const handleSelectEpisode = (idx: number) => {
    setSelectedEpIndex(idx);
    setSelectedSceneIndex(0);
    setActiveTool("continuity");
    setActionError(null);
  };

  const runBackendAction = async (
    label: string,
    fn: (backendId: string) => Promise<void>,
  ) => {
    const backendId = activeProject.backendId;
    if (!backendId) return;
    setActionError(null);
    setBusyAction(label);
    try {
      await fn(backendId);
      await refreshBackendProject(backendId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed.";
      setActionError(msg);
      notify(msg, "info");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateOutline = async () => {
    await runBackendAction("outline", async (backendId) => {
      await generateOutline(backendId);
      notify("Regenerated story outline with Gemini AI");
    });
  };

  const handleSaveOutline = async () => {
    await runBackendAction("save-outline", async (backendId) => {
      const mainPlots = activeProject.outline.mainPlot
        .split(/\n{2,}/)
        .map((s) => s.trim())
        .filter(Boolean);
      await updateOutlineApi(backendId, {
        synopsis: activeProject.outline.synopsis,
        main_plots: mainPlots.length > 0 ? mainPlots : undefined,
        sub_plots: activeProject.outline.subPlots.filter((s) => s.trim()),
        character_arcs: activeProject.outline.characterArcs.filter(
          (a) => a.name.trim() && a.arc.trim(),
        ),
      });
      notify("Saved outline changes (re-approve before drafting scripts)");
    });
  };

  const handleToggleOutlineApproval = async () => {
    if (!isBackendProject) {
      updateOutline(activeProject.id, {
        approved: !activeProject.outline.approved,
      });
      notify(
        activeProject.outline.approved
          ? "Outline set back to review"
          : "Story outline approved",
      );
      return;
    }
    const nextApproved = !activeProject.outline.approved;
    await runBackendAction("approve-outline", async (backendId) => {
      await approveOutlineApi(backendId, nextApproved);
      notify(
        nextApproved
          ? "Story outline approved — ready to generate episode drafts"
          : "Outline reopened for edits",
      );
    });
  };

  const handleCancelStream = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setStreamingEpNumber(null);
    setStreamPhaseMessage("");
    setBusyAction(null);
    notify("Stopped draft streaming (completed scenes were saved)", "info");
  };

  const handleGenerateEpisodeDraft = async (epNumber: number) => {
    const backendId = activeProject.backendId;
    if (!backendId) return;
    if (streamingEpNumber !== null) {
      notify("Wait for the current episode stream to finish or cancel it first.", "info");
      return;
    }

    const targetEpisode = activeProject.episodes.find((ep) => ep.number === epNumber);
    if (!targetEpisode) return;

    const controller = new AbortController();
    streamAbortRef.current = controller;

    setActionError(null);
    setBusyAction(`gen-ep-${epNumber}`);
    setStreamingEpNumber(epNumber);
    setStreamPhaseMessage("Connecting to story generator...");
    setStreamScenesDone(0);
    setStreamTotalScenes(0);
    setStreamAccumulatedSec(0);
    setStreamTargetSec(
      targetEpisode.targetDurationSeconds ?? activeProject.targetDurationSeconds ?? 0,
    );
    setStreamDialogueWords(0);
    setIsEditingScene(false);
    setActiveTool("continuity");

    let clearedForNewRun = false;
    try {
      await streamEpisodeDraftApi(
        backendId,
        epNumber,
        { include_follow_cta_suggestion: false },
        {
          onStarted: (evt) => {
            setStreamTotalScenes(evt.planned_scene_count);
            setStreamTargetSec(evt.target_duration_seconds);
          },
          onStatus: (evt) => {
            setStreamPhaseMessage(evt.message);
          },
          onPlan: (evt) => {
            setStreamTotalScenes(evt.total_scenes);
            setStreamTargetSec(evt.target_duration_seconds);
            clearedForNewRun = true;
            updateEpisode(activeProject.id, targetEpisode.id, (ep) => ({
              ...ep,
              title: evt.episode_title || ep.title,
              status: "draft",
              scenes: [],
              estimatedDurationSeconds: 0,
              dialogueWords: 0,
              totalWords: 0,
              continuityNote: "Streaming scenes in progress...",
            }));
            setSelectedSceneIndex(0);
          },
          onScene: (evt) => {
            setStreamScenesDone(evt.scene_number);
            setStreamTotalScenes(evt.total_scenes);
            setStreamAccumulatedSec(evt.accumulated_duration_seconds);
            setStreamTargetSec(evt.target_duration_seconds);
            setStreamDialogueWords(evt.accumulated_dialogue_words);
            const mapped = mapBackendSceneToFrontend(
              targetEpisode.id,
              evt.scene,
              evt.scene_number - 1,
            );
            updateEpisode(activeProject.id, targetEpisode.id, (ep) => {
              const baseScenes = clearedForNewRun ? ep.scenes : [];
              clearedForNewRun = true;
              const nextScenes = [...baseScenes.filter((s) => s.number !== mapped.number), mapped].sort(
                (a, b) => a.number - b.number,
              );
              return {
                ...ep,
                generated: true,
                scenes: nextScenes,
                estimatedDurationSeconds: evt.accumulated_duration_seconds,
                dialogueWords: evt.accumulated_dialogue_words,
                totalWords: evt.accumulated_words,
              };
            });
          },
          onComplete: (evt) => {
            const finalEp = mapBackendEpisodeToFrontend(evt.episode);
            updateEpisode(activeProject.id, targetEpisode.id, () => finalEp);
            notify(
              `${isSingleStory ? "Story draft" : `Episode ${pad2(epNumber)}`} ready — ` +
                `est. ${formatMmSs(evt.actual_duration_seconds)} (${evt.dialogue_words} dialogue words)`,
            );
          },
        },
        controller.signal,
      );
      await refreshBackendProject(backendId);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        await refreshBackendProject(backendId);
        return;
      }
      const msg = err instanceof Error ? err.message : "Episode streaming failed.";
      setActionError(msg);
      notify(msg, "info");
      await refreshBackendProject(backendId);
    } finally {
      streamAbortRef.current = null;
      setStreamingEpNumber(null);
      setStreamPhaseMessage("");
      setBusyAction(null);
    }
  };

  const handleSaveEpisodeToBackend = async () => {
    if (!activeEpisode || !isBackendProject) return;
    await runBackendAction("save-ep", async (backendId) => {
      await updateEpisodeApi(backendId, activeEpisode.number, {
        title: activeEpisode.title,
        script_scenes: mapFrontendScenesToBackend(activeEpisode.scenes),
        follow_cta: activeEpisode.followCtaEnabled
          ? activeEpisode.followCtaText.trim() || null
          : null,
      });
      notify(`Saved Episode ${pad2(activeEpisode.number)} changes`);
    });
  };

  const handleValidateContinuity = async () => {
    if (!activeEpisode || !isBackendProject) return;
    await runBackendAction("validate-continuity", async (backendId) => {
      const result = await validateEpisodeContinuityApi(
        backendId,
        activeEpisode.number,
      );
      notify(
        result.valid
          ? `Continuity passed for Episode ${pad2(activeEpisode.number)}`
          : `Continuity issues found in Episode ${pad2(activeEpisode.number)}`,
        result.valid ? "success" : "info",
      );
    });
  };

  const handleApproveScript = async () => {
    if (!activeEpisode) return;
    const nextApproved = !isApproved;
    if (!isBackendProject) {
      updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
        ...ep,
        status: nextApproved ? "approved" : "draft",
      }));
      notify(
        nextApproved
          ? `Episode ${pad2(activeEpisode.number)} approved for production`
          : `Episode ${pad2(activeEpisode.number)} reopened as draft`,
      );
      return;
    }
    await runBackendAction("approve-ep", async (backendId) => {
      await approveEpisodeApi(backendId, activeEpisode.number, nextApproved);
      notify(
        nextApproved
          ? `Episode ${pad2(activeEpisode.number)} approved`
          : `Episode ${pad2(activeEpisode.number)} reopened as draft`,
      );
    });
  };

  const handleAddScene = () => {
    if (!activeEpisode) return;
    addSceneToEpisode(activeProject.id, activeEpisode.id);
    setSelectedSceneIndex(activeEpisode.scenes.length);
    setActiveTool("continuity");
  };

  const applyRefinement = (id: string, patch: string) => {
    if (!activeEpisode || !activeScene) return;
    updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
      ...ep,
      scenes: ep.scenes.map((sc) => {
        if (sc.id !== activeScene.id) return sc;
        if (patch === "TRIM_ELIAN") {
          return {
            ...sc,
            dialogue: sc.dialogue.map((d) =>
              d.speaker.toUpperCase().includes("ELIAN")
                ? {
                    ...d,
                    line:
                      d.line.split(".")[0].trim() + ".",
                  }
                : d,
            ),
          };
        }
        return {
          ...sc,
          actionOpening: sc.actionOpening.includes(patch.trim())
            ? sc.actionOpening
            : `${sc.actionOpening}${patch}`,
        };
      }),
    }));
    setAppliedRefinements((prev) => Array.from(new Set([...prev, id])));
    notify("Applied AI refinement to current scene");
  };

  const handleExport = (format: "pdf" | "txt" | "docx") => {
    if (!activeEpisode) return;
    exportScriptFile(activeProject, activeEpisode, format);
    notify(
      format === "pdf"
        ? "Opened printable PDF view for saving"
        : `Downloaded Episode ${pad2(activeEpisode.number)} as .${format.toUpperCase()}`,
    );
    setExportOpen(false);
  };

  const toolItems: { id: ToolTab; label: string }[] = useMemo(
    () => [
      { id: "synopsis", label: "Synopsis" },
      { id: "plots", label: "Main plot & subplots" },
      { id: "arcs", label: "Character arcs" },
      { id: "continuity", label: "Continuity check" },
    ],
    [],
  );

  if (!activeEpisode) return null;

  const prevEpisode = safeEpIndex > 0 ? activeProject.episodes[safeEpIndex - 1] : null;
  const prevReady = !prevEpisode || prevEpisode.scenes.length > 0;
  const canGenerateActiveEp =
    isBackendProject && activeProject.outline.approved && prevReady;

  return (
    <div>
      <PageHeader
        eyebrow="WORKSPACE / SCRIPT STUDIO"
        title="Shape the story, scene by scene."
        subtitle="Review the narrative, refine dialogue, and approve the script before production."
        right={<span className="sv-step-pill">STEP 02 · SCRIPT</span>}
      />

      {actionError && (
        <div className="mb-4 rounded-xl border border-[#7f1d1d] bg-[#2a1215] px-4 py-3 text-[13px] text-[#fca5a5]">
          {actionError}
        </div>
      )}

      {/* Top Toolbar */}
      <div className="sv-card px-5 py-3.5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <select
            value={activeProject.id}
            onChange={(e) => {
              setActiveProjectId(e.target.value);
              setSelectedEpIndex(0);
              setSelectedSceneIndex(0);
              setActionError(null);
            }}
            aria-label="Select project"
            className="bg-transparent text-[12px] font-semibold tracking-[0.1em] uppercase text-[#e4e4ec] focus:outline-none cursor-pointer pr-1"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#17171c] text-white">
                {p.title.toUpperCase()}
              </option>
            ))}
          </select>
          <span className="text-[#52525e] text-xs">/</span>
          <span className="text-[12px] font-semibold tracking-[0.1em] uppercase text-[#d4d4dc]">
            EPISODE {pad2(activeEpisode.number)}
          </span>
          {isBackendProject && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.09em] uppercase border bg-[#1d182b] border-[#6d28d9]/60 text-[#c4b5fd]">
              LIVE API
            </span>
          )}
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.09em] uppercase border ${
              isApproved
                ? "bg-[#10b981]/15 border-[#34d399]/50 text-[#6ee7b7]"
                : "bg-[#23232c] border-[#3a3a46] text-[#b4b4c0]"
            }`}
          >
            {isApproved
              ? "APPROVED"
              : activeEpisode.scenes.length > 0
                ? "DRAFT · SAVED"
                : "NOT GENERATED"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isBackendProject && (
            <span className="text-[11px] font-mono text-[#a1a1aa] px-2.5 py-1 rounded-lg border border-[#2a2a33] bg-[#141419]">
              EST. {formatMmSs(activeEpisode.estimatedDurationSeconds ?? 0)} / TARGET{" "}
              {formatMmSs(
                activeEpisode.targetDurationSeconds ??
                  activeProject.targetDurationSeconds ??
                  180,
              )}
              {(activeEpisode.dialogueWords ?? 0) > 0
                ? ` · ${activeEpisode.dialogueWords} DL WORDS`
                : ""}
            </span>
          )}
          <button
            type="button"
            disabled={activeEpisode.scenes.length === 0 || streamingEpNumber !== null}
            onClick={() => setExportOpen(true)}
            className="sv-btn-secondary py-2 px-4 text-[13px] disabled:opacity-50"
          >
            <span>Export</span>
          </button>
          <button
            type="button"
            disabled={busyAction !== null || activeEpisode.scenes.length === 0}
            onClick={() => void handleApproveScript()}
            className="sv-btn-primary py-2 px-4 text-[13px] disabled:opacity-50"
          >
            <span>
              {busyAction === "approve-ep"
                ? "Saving..."
                : isApproved
                  ? "Approved"
                  : "Approve script"}
            </span>
            <IconCheck className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3-Column Studio Grid */}
      <div className="grid xl:grid-cols-[248px_1fr_268px] gap-5 items-start">
        {/* Left Column */}
        <div className="space-y-4">
          <section className="sv-card p-4">
            <p className="sv-eyebrow text-[10.5px] px-1 mb-3">
              Episode outline
            </p>
            <div className="space-y-2">
              {activeProject.episodes.map((ep, idx) => {
                const active = idx === safeEpIndex;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => handleSelectEpisode(idx)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? "bg-[#1d182b] border-[#8b5cf6]"
                        : "bg-[#141419] border-transparent hover:border-[#2e2e39] hover:bg-[#191920]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-white truncate">
                        <span className="font-mono text-[#8b8b98] mr-1.5 text-[11px]">
                          {pad2(ep.number)}
                        </span>
                        {ep.title}
                      </span>
                      {streamingEpNumber === ep.number ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-[#7c3aed]/20 border border-[#8b5cf6]/50 text-[#c4b5fd] shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#a78bfa] animate-pulse" />
                          {streamTotalScenes > 0
                            ? `${streamScenesDone}/${streamTotalScenes}`
                            : "..."}
                        </span>
                      ) : ep.status === "approved" ? (
                        <IconCheckCircle className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                      ) : null}
                    </div>
                    <div className="text-[11.5px] text-[#71717a] mt-1 pl-6">
                      {streamingEpNumber === ep.number
                        ? `Loading · ${formatMmSs(streamAccumulatedSec)} / ${formatMmSs(streamTargetSec)}`
                        : ep.scenes.length > 0
                          ? `${ep.scenes.length} ${ep.scenes.length === 1 ? "scene" : "scenes"}${
                              (ep.estimatedDurationSeconds ?? 0) > 0
                                ? ` · ${formatMmSs(ep.estimatedDurationSeconds ?? 0)}`
                                : ""
                            }`
                          : "Not generated"}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="sv-card p-4">
            <p className="sv-eyebrow text-[10.5px] px-1 mb-2.5">Script tools</p>
            <div className="space-y-1">
              {toolItems.map((item) => {
                const active = activeTool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTool(item.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                      active
                        ? "bg-[#1e2636] text-[#93c5fd] font-medium"
                        : "text-[#b4b4c0] hover:text-white hover:bg-[#1d1d25]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Center Column */}
        <div className="space-y-4 min-w-0">
          {activeTool === "synopsis" && (
            <section className="sv-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="sv-eyebrow text-[10.5px]">Story outline</p>
                  <h2 className="font-editorial text-2xl text-white mt-1">
                    Synopsis
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isBackendProject && (
                    <>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleRegenerateOutline()}
                        className="sv-btn-secondary text-xs py-1.5 px-3 disabled:opacity-50"
                      >
                        {busyAction === "outline" ? "Generating..." : "Regenerate"}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleSaveOutline()}
                        className="sv-btn-secondary text-xs py-1.5 px-3 disabled:opacity-50"
                      >
                        {busyAction === "save-outline" ? "Saving..." : "Save"}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleToggleOutlineApproval()}
                    className={
                      activeProject.outline.approved
                        ? "px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#10b981]/15 border border-[#34d399]/50 text-[#6ee7b7] cursor-pointer disabled:opacity-50"
                        : "sv-btn-primary text-xs py-2 px-3.5 disabled:opacity-50"
                    }
                  >
                    {busyAction === "approve-outline"
                      ? "Saving..."
                      : activeProject.outline.approved
                        ? "Outline approved ✓"
                        : "Approve outline"}
                  </button>
                </div>
              </div>
              <textarea
                value={activeProject.outline.synopsis}
                onChange={(e) =>
                  updateOutline(activeProject.id, { synopsis: e.target.value })
                }
                rows={7}
                className="w-full rounded-xl bg-[#0e0e12] border border-[#2a2a33] focus:border-[#8b5cf6] focus:outline-none p-4 text-[14.5px] leading-relaxed text-[#e4e4ec]"
              />
            </section>
          )}

          {activeTool === "plots" && (
            <section className="sv-card p-6 space-y-5">
              <div>
                <p className="sv-eyebrow text-[10.5px]">Narrative structure</p>
                <h2 className="font-editorial text-2xl text-white mt-1">
                  Main plot &amp; subplots
                </h2>
              </div>
              <div>
                <label className="sv-eyebrow text-[10.5px] block mb-2">
                  Main plot
                </label>
                <textarea
                  value={activeProject.outline.mainPlot}
                  onChange={(e) =>
                    updateOutline(activeProject.id, { mainPlot: e.target.value })
                  }
                  rows={3}
                  className="w-full rounded-xl bg-[#0e0e12] border border-[#2a2a33] focus:border-[#8b5cf6] focus:outline-none p-3.5 text-sm leading-relaxed text-[#e4e4ec]"
                />
              </div>
              <div className="space-y-2.5">
                <span className="sv-eyebrow text-[10.5px] block">Sub-plots</span>
                {activeProject.outline.subPlots.map((sp, i) => (
                  <div key={i} className="flex gap-2.5 items-start">
                    <span className="text-xs font-mono text-[#71717a] mt-2.5">
                      {pad2(i + 1)}
                    </span>
                    <input
                      value={sp}
                      onChange={(e) => {
                        const next = [...activeProject.outline.subPlots];
                        next[i] = e.target.value;
                        updateOutline(activeProject.id, { subPlots: next });
                      }}
                      className="flex-1 rounded-lg bg-[#0e0e12] border border-[#2a2a33] focus:border-[#8b5cf6] focus:outline-none px-3.5 py-2 text-sm text-[#e4e4ec]"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    updateOutline(activeProject.id, {
                      subPlots: [
                        ...activeProject.outline.subPlots,
                        "New secondary thread weaving back into the finale.",
                      ],
                    })
                  }
                  className="sv-btn-secondary text-xs py-1.5 px-3 mt-1"
                >
                  <IconPlus className="w-3.5 h-3.5" />
                  <span>Add subplot</span>
                </button>
              </div>
            </section>
          )}

          {activeTool === "arcs" && (
            <section className="sv-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="sv-eyebrow text-[10.5px]">Cast journey</p>
                  <h2 className="font-editorial text-2xl text-white mt-1">
                    Character arcs
                  </h2>
                </div>
                <Link
                  to="/character-vault"
                  className="text-xs font-medium text-[#a78bfa] hover:text-white inline-flex items-center gap-1"
                >
                  <span>Open Character Vault</span>
                  <IconArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="space-y-3">
                {activeProject.outline.characterArcs.map((arc, i) => (
                  <div key={i} className="sv-card-inner p-4">
                    <div className="font-editorial text-lg text-white">
                      {arc.name}
                    </div>
                    <p className="text-[13.5px] text-[#a1a1aa] mt-1 leading-relaxed">
                      {arc.arc}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTool === "continuity" && streamingEpNumber === activeEpisode.number && (
            <section className="rounded-xl border border-[#4c3a7a] bg-[#171324] px-4 py-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#a78bfa] animate-pulse shrink-0" />
                  <span className="text-[12.5px] font-medium text-[#e9d5ff] truncate">
                    {streamPhaseMessage || "Streaming scenes..."}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] font-mono text-[#c4b5fd]">
                    {streamTotalScenes > 0
                      ? `${streamScenesDone}/${streamTotalScenes} scenes`
                      : "Planning"}
                    {streamTargetSec > 0
                      ? ` · ${formatMmSs(streamAccumulatedSec)} / ${formatMmSs(streamTargetSec)}`
                      : ""}
                    {streamDialogueWords > 0 ? ` · ${streamDialogueWords} dl words` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelStream}
                    className="text-[11px] font-medium text-[#fca5a5] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#2b2342] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#60a5fa] transition-all duration-500"
                  style={{
                    width:
                      streamTotalScenes > 0
                        ? `${Math.max(6, Math.round((streamScenesDone / streamTotalScenes) * 100))}%`
                        : "8%",
                  }}
                />
              </div>
            </section>
          )}

          {activeTool === "continuity" &&
            !activeScene &&
            streamingEpNumber !== activeEpisode.number && (
            <section className="sv-card p-8 text-center space-y-4">
              <p className="sv-eyebrow text-[10.5px]">
                {isSingleStory
                  ? activeEpisode.title
                  : `EPISODE ${pad2(activeEpisode.number)} · ${activeEpisode.title}`}
              </p>
              <h2 className="font-editorial text-2xl text-white">
                {activeProject.outline.approved
                  ? isSingleStory
                    ? "Ready to stream your story draft"
                    : `Ready to draft Episode ${pad2(activeEpisode.number)}`
                  : "Approve the outline first"}
              </h2>
              <p className="text-[13.5px] text-[#a1a1aa] max-w-md mx-auto leading-relaxed">
                {!activeProject.outline.approved
                  ? "Review Synopsis, Main plot & subplots, and Character arcs, then click Approve outline to unlock scene-by-scene draft streaming."
                  : !prevReady && prevEpisode
                    ? `Generate Episode ${pad2(prevEpisode.number)} first so continuity rolls cleanly into Episode ${pad2(activeEpisode.number)}.`
                    : `Target length: ${formatMmSs(
                        activeEpisode.targetDurationSeconds ??
                          activeProject.targetDurationSeconds ??
                          180,
                      )}. Scenes stream in parts one by one via SSE so pacing matches your selected duration.`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {!activeProject.outline.approved ? (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleToggleOutlineApproval()}
                    className="sv-btn-primary px-5 py-2.5 text-sm disabled:opacity-50"
                  >
                    Approve outline
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canGenerateActiveEp || busyAction !== null}
                    onClick={() => void handleGenerateEpisodeDraft(activeEpisode.number)}
                    className="sv-btn-primary px-5 py-2.5 text-sm disabled:opacity-50"
                  >
                    {isSingleStory
                      ? "Generate story draft (SSE)"
                      : `Generate Episode ${pad2(activeEpisode.number)} draft`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTool("synopsis")}
                  className="sv-btn-secondary px-4 py-2.5 text-sm"
                >
                  Review outline
                </button>
              </div>
            </section>
          )}

          {activeTool === "continuity" &&
            !activeScene &&
            streamingEpNumber === activeEpisode.number && (
              <section className="sv-card p-6 space-y-3 animate-pulse">
                <div className="h-3 w-40 rounded bg-[#2a243d]" />
                <div className="h-4 w-full rounded bg-[#23232e]" />
                <div className="h-4 w-5/6 rounded bg-[#23232e]" />
                <div className="h-4 w-2/3 rounded bg-[#23232e]" />
                <p className="text-[12px] text-[#a78bfa] pt-2">
                  Preparing beat sheet and waiting for Scene 01...
                </p>
              </section>
            )}

          {activeTool === "continuity" && activeScene && (
            <>
              {/* Scene selector chips when multiple scenes exist */}
              {activeEpisode.scenes.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {activeEpisode.scenes.map((sc, idx) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setSelectedSceneIndex(idx)}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                        idx === safeSceneIndex
                          ? "bg-[#231b36] border-[#8b5cf6] text-white"
                          : "bg-[#15151b] border-[#2a2a33] text-[#a1a1aa] hover:text-white"
                      }`}
                    >
                      Scene {pad2(sc.number)} · {sc.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Screenplay Page Card */}
              <section className="sv-card p-6 sm:p-7">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#25252f]">
                  <span className="sv-eyebrow text-[10.5px] tracking-[0.1em]">
                    EPISODE {pad2(activeEpisode.number)} / SCENE{" "}
                    {pad2(activeScene.number)}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-mono text-[#71717a]">
                      {activeScene.durationEst}
                    </span>
                    {isBackendProject && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleGenerateEpisodeDraft(activeEpisode.number)}
                        className="text-[11.5px] font-medium text-[#93c5fd] hover:text-white cursor-pointer disabled:opacity-50"
                      >
                        {busyAction === `gen-ep-${activeEpisode.number}`
                          ? "Regenerating..."
                          : "Regenerate"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingScene && isBackendProject) {
                          void handleSaveEpisodeToBackend();
                        }
                        setIsEditingScene((v) => !v);
                      }}
                      className="text-[11.5px] font-medium text-[#a78bfa] hover:text-white cursor-pointer"
                    >
                      {isEditingScene
                        ? isBackendProject
                          ? "Save & done"
                          : "Done editing"
                        : "Edit"}
                    </button>
                  </div>
                </div>

                {!isEditingScene ? (
                  <div className="pt-6 space-y-5 font-mono text-[13.5px] leading-[1.7] text-[#e4e4ec]">
                    <div className="text-[#c4b5fd] text-[12px] font-medium tracking-[0.08em] uppercase">
                      {activeScene.slugline}
                    </div>

                    <p className="text-[#d8d8e2] font-sans text-[14.5px] leading-[1.68]">
                      {activeScene.actionOpening}
                    </p>

                    <div className="space-y-4 py-2">
                      {activeScene.dialogue.map((d) => (
                        <div key={d.id} className="text-center max-w-md mx-auto">
                          <div className="text-[11px] tracking-[0.16em] uppercase text-[#a78bfa] font-sans font-semibold">
                            {d.speaker}
                          </div>
                          <div className="font-sans text-[14.5px] text-white mt-0.5">
                            {d.line}
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-[#d8d8e2] font-sans text-[14.5px] leading-[1.68]">
                      {activeScene.actionClosing}
                    </p>
                  </div>
                ) : (
                  <div className="pt-5 space-y-4">
                    <div>
                      <label className="sv-eyebrow text-[10px] block mb-1.5">
                        Slugline
                      </label>
                      <input
                        value={activeScene.slugline}
                        onChange={(e) =>
                          updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
                            ...ep,
                            scenes: ep.scenes.map((sc) =>
                              sc.id === activeScene.id
                                ? { ...sc, slugline: e.target.value }
                                : sc,
                            ),
                          }))
                        }
                        className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3b] px-3 py-2 text-xs font-mono text-[#c4b5fd] uppercase focus:outline-none focus:border-[#8b5cf6]"
                      />
                    </div>
                    <div>
                      <label className="sv-eyebrow text-[10px] block mb-1.5">
                        Opening action
                      </label>
                      <textarea
                        rows={3}
                        value={activeScene.actionOpening}
                        onChange={(e) =>
                          updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
                            ...ep,
                            scenes: ep.scenes.map((sc) =>
                              sc.id === activeScene.id
                                ? { ...sc, actionOpening: e.target.value }
                                : sc,
                            ),
                          }))
                        }
                        className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3b] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
                      />
                    </div>
                    {activeScene.dialogue.map((d) => (
                      <div key={d.id} className="grid grid-cols-[120px_1fr] gap-2">
                        <input
                          value={d.speaker}
                          onChange={(e) =>
                            updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
                              ...ep,
                              scenes: ep.scenes.map((sc) =>
                                sc.id === activeScene.id
                                  ? {
                                      ...sc,
                                      dialogue: sc.dialogue.map((dl) =>
                                        dl.id === d.id
                                          ? { ...dl, speaker: e.target.value }
                                          : dl,
                                      ),
                                    }
                                  : sc,
                              ),
                            }))
                          }
                          className="rounded-lg bg-[#0d0d11] border border-[#2f2f3b] px-2.5 py-2 text-xs uppercase text-[#a78bfa] focus:outline-none focus:border-[#8b5cf6]"
                        />
                        <input
                          value={d.line}
                          onChange={(e) =>
                            updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
                              ...ep,
                              scenes: ep.scenes.map((sc) =>
                                sc.id === activeScene.id
                                  ? {
                                      ...sc,
                                      dialogue: sc.dialogue.map((dl) =>
                                        dl.id === d.id
                                          ? { ...dl, line: e.target.value }
                                          : dl,
                                      ),
                                    }
                                  : sc,
                              ),
                            }))
                          }
                          className="rounded-lg bg-[#0d0d11] border border-[#2f2f3b] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
                        />
                      </div>
                    ))}
                    <div>
                      <label className="sv-eyebrow text-[10px] block mb-1.5">
                        Closing beat
                      </label>
                      <textarea
                        rows={2}
                        value={activeScene.actionClosing}
                        onChange={(e) =>
                          updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
                            ...ep,
                            scenes: ep.scenes.map((sc) =>
                              sc.id === activeScene.id
                                ? { ...sc, actionClosing: e.target.value }
                                : sc,
                            ),
                          }))
                        }
                        className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3b] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
                      />
                    </div>
                  </div>
                )}

                {/* Optional Follow CTA (from README) */}
                <div className="mt-6 pt-4 border-t border-[#24242d]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[12.5px] font-medium text-[#d4d4dc]">
                        Optional follow CTA
                      </span>
                      <span className="ml-2 text-[10.5px] text-[#71717a]">
                        Excluded from next episode continuity
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
                          ...ep,
                          followCtaEnabled: !ep.followCtaEnabled,
                        }))
                      }
                      className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                        activeEpisode.followCtaEnabled
                          ? "bg-[#7c3aed]"
                          : "bg-[#2e2e39]"
                      }`}
                      role="switch"
                      aria-checked={activeEpisode.followCtaEnabled}
                      aria-label="Toggle optional follow CTA"
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform translate-y-[0.5px] ${
                          activeEpisode.followCtaEnabled
                            ? "translate-x-5"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                  {activeEpisode.followCtaEnabled && (
                    <div className="mt-2.5 flex gap-2">
                      <input
                        value={activeEpisode.followCtaText}
                        onChange={(e) =>
                          updateEpisode(activeProject.id, activeEpisode.id, (ep) => ({
                            ...ep,
                            followCtaText: e.target.value,
                          }))
                        }
                        placeholder="Follow for the next episode!"
                        className="flex-1 rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-xs text-[#e4e4ec] focus:outline-none focus:border-[#8b5cf6]"
                      />
                      {isBackendProject && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleSaveEpisodeToBackend()}
                          className="sv-btn-secondary text-xs px-3 py-1.5 disabled:opacity-50"
                        >
                          Save CTA
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Continuity Validation Card */}
              <div
                className={`rounded-xl border px-4 py-3.5 flex items-start justify-between gap-3 ${
                  activeEpisode.continuityPassed
                    ? "border-[#1f5e48] bg-[#10211b]"
                    : "border-[#92400e] bg-[#24180c]"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <IconCheckCircle
                    className={`w-4.5 h-4.5 shrink-0 mt-0.5 ${
                      activeEpisode.continuityPassed
                        ? "text-[#34d399]"
                        : "text-[#fbbf24]"
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] font-semibold tracking-[0.09em] uppercase ${
                        activeEpisode.continuityPassed
                          ? "text-[#4ade80]"
                          : "text-[#fbbf24]"
                      }`}
                    >
                      CONTINUITY VALIDATION ·{" "}
                      {activeEpisode.continuityPassed ? "PASS" : "NEEDS REVIEW"}
                    </div>
                    <p
                      className={`text-[12.5px] mt-1 leading-relaxed ${
                        activeEpisode.continuityPassed
                          ? "text-[#b4e3cf]/85"
                          : "text-[#fde68a]/85"
                      }`}
                    >
                      {activeEpisode.continuityNote}
                      {activeEpisode.followCtaEnabled
                        ? " Follow CTA is isolated from story context."
                        : ""}
                    </p>
                  </div>
                </div>
                {isBackendProject && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleValidateContinuity()}
                    className="sv-btn-secondary text-[11px] py-1.5 px-3 shrink-0 disabled:opacity-50"
                  >
                    {busyAction === "validate-continuity" ? "Checking..." : "Re-check"}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleAddScene}
                className="sv-btn-secondary py-2 px-4 text-[13px]"
              >
                <IconPlus className="w-3.5 h-3.5" />
                <span>Add scene</span>
              </button>
            </>
          )}
        </div>

        {/* Right Column */}
        <aside className="space-y-4">
          <section className="sv-card p-5">
            <p className="sv-eyebrow text-[10.5px] text-[#a78bfa]">
              Story Verse AI
            </p>
            <h3 className="font-editorial text-[1.45rem] font-medium text-white mt-1.5 leading-tight">
              Script copilot
            </h3>
            <p className="text-[12.5px] text-[#8b8b98] mt-1.5 leading-relaxed">
              Keep the tone, pacing and character voices consistent.
            </p>

            <p className="sv-eyebrow text-[10px] mt-5 mb-2.5">
              Suggested refinements
            </p>
            <div className="space-y-2">
              {COPILOT_REFINEMENTS.map((item) => {
                const applied = appliedRefinements.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => applyRefinement(item.id, item.patch)}
                    className={`w-full text-left p-3 rounded-xl border text-[12.5px] leading-snug transition-colors cursor-pointer ${
                      applied
                        ? "bg-[#1d182b] border-[#7c3aed]/70 text-[#e9d5ff]"
                        : "bg-[#131318] border-[#2a2a33] text-[#d4d4dc] hover:border-[#464657] hover:text-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span>{item.label}</span>
                      {applied && (
                        <IconCheck className="w-3.5 h-3.5 text-[#c4b5fd] shrink-0 mt-0.5" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowSuggestionsModal(true)}
              className="sv-btn-secondary w-full mt-4 py-2 text-[12.5px]"
            >
              Review suggestions
            </button>
          </section>

          <section className="sv-card p-5">
            <p className="sv-eyebrow text-[10.5px]">Approval required</p>
            <p className="text-[12.5px] text-[#8b8b98] mt-2 leading-relaxed">
              You stay in control. Nothing moves to production until you approve
              it.
            </p>
            {isApproved && (
              <Link
                to="/production-studio"
                className="sv-btn-primary w-full mt-4 py-2 text-[12.5px]"
              >
                <span>Open Production Studio</span>
                <IconArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </section>
        </aside>
      </div>

      {/* Export Modal */}
      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        eyebrow="SCRIPT EXPORT"
        title={`Export Episode ${pad2(activeEpisode.number)}`}
        subtitle="Download your synopsis and screenplay in your preferred format."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-2.5">
          {[
            {
              id: "pdf" as const,
              label: "Export as PDF",
              desc: "Formatted screenplay ready to print or save as PDF",
            },
            {
              id: "docx" as const,
              label: "Export as DOCX",
              desc: "Editable Word document including synopsis & outline",
            },
            {
              id: "txt" as const,
              label: "Export as TXT",
              desc: "Clean plain-text script for quick sharing",
            },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleExport(opt.id)}
              className="w-full flex items-center justify-between gap-4 p-4 rounded-xl border border-[#2a2a33] bg-[#141419] hover:border-[#7c3aed] hover:bg-[#1b1728] text-left transition-all cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-white">
                  {opt.label}
                </div>
                <div className="text-xs text-[#8b8b98] mt-0.5">{opt.desc}</div>
              </div>
              <IconDownload className="w-4 h-4 text-[#a78bfa] shrink-0" />
            </button>
          ))}
        </div>
      </Modal>

      {/* Review Suggestions Modal */}
      <Modal
        open={showSuggestionsModal}
        onClose={() => setShowSuggestionsModal(false)}
        eyebrow="SCRIPT COPILOT"
        title="Review AI suggestions"
        subtitle="Apply any refinement directly to the active scene."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3">
          {COPILOT_REFINEMENTS.map((item) => {
            const applied = appliedRefinements.includes(item.id);
            return (
              <div
                key={item.id}
                className="sv-card-inner p-4 flex items-center justify-between gap-4"
              >
                <div className="text-sm text-[#e4e4ec]">{item.label}</div>
                <button
                  type="button"
                  onClick={() => applyRefinement(item.id, item.patch)}
                  className={
                    applied
                      ? "px-3 py-1.5 rounded-lg text-xs font-medium bg-[#10b981]/15 border border-[#34d399]/50 text-[#6ee7b7] cursor-pointer"
                      : "sv-btn-primary text-xs py-1.5 px-3 shrink-0"
                  }
                >
                  {applied ? "Applied" : "Apply"}
                </button>
              </div>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}

import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/production-studio";
import { PageHeader } from "~/components/app-shell";
import {
  IconArrowRight,
  IconArrowUpRight,
  IconCheckCircle,
  IconClapperboard,
  IconCompass,
  IconDoor,
  IconDownload,
  IconFilm,
  IconFlame,
  IconMoonStars,
  IconSparkles,
  IconVoice,
} from "~/components/icons";
import { Modal } from "~/components/modal";
import { useStoryVerse } from "~/context/storyverse-context";
import type {
  AspectRatio,
  FrameIconType,
  StoryboardFrame,
  VisualStyle,
} from "~/data/seed";
import { exportStoryboardSheet } from "~/utils/export";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Production Studio — Story Verse" },
    {
      name: "description",
      content: "Configure aspect ratio, visual style, audio/lip-sync, and generate storyboards and AI videos.",
    },
  ];
}

const ASPECT_RATIOS: { id: AspectRatio; label: string }[] = [
  { id: "16:9", label: "Landscape" },
  { id: "9:16", label: "Portrait" },
  { id: "1:1", label: "Square" },
];

const VISUAL_STYLES: VisualStyle[] = [
  "3D animation",
  "2D animation",
  "Real person",
];

function FrameIcon({
  icon,
  className,
}: {
  icon: FrameIconType;
  className?: string;
}) {
  switch (icon) {
    case "moon":
      return <IconMoonStars className={className} />;
    case "compass":
      return <IconCompass className={className} />;
    case "flame":
      return <IconFlame className={className} />;
    case "voice":
      return <IconVoice className={className} />;
    case "door":
      return <IconDoor className={className} />;
    default:
      return <IconClapperboard className={className} />;
  }
}

function ToggleRow({
  label,
  checked,
  onToggle,
  activeColor = "bg-[#7c3aed]",
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
  activeColor?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-[12.5px] text-[#c7c7d2]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={`relative inline-flex items-center h-5.5 w-11 rounded-full transition-colors cursor-pointer shrink-0 ${
          checked ? activeColor : "bg-[#2c2c37]"
        }`}
      >
        <span
          className={`text-[8.5px] font-bold tracking-wider text-white/90 pl-1.5 transition-opacity ${
            checked ? "opacity-100" : "opacity-0"
          }`}
        >
          ON
        </span>
        <span
          className={`absolute w-4 h-4 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-[25px]" : "translate-x-[3px]"
          }`}
        />
      </button>
    </div>
  );
}

function GeneratedFrameArt({
  frame,
  visualStyle,
}: {
  frame: StoryboardFrame;
  visualStyle: VisualStyle;
}) {
  return (
    <div
      className="relative w-full h-full overflow-hidden flex items-center justify-center"
      style={{
        background: `radial-gradient(circle at 68% 34%, hsl(${frame.seedHue}, 75%, 38%) 0%, hsl(${frame.seedHue}, 48%, 18%) 48%, #0e0e14 100%)`,
      }}
    >
      {/* Stylized cinematic landscape SVG */}
      <svg
        viewBox="0 0 320 180"
        className="w-full h-full"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <circle
          cx="222"
          cy="56"
          r="26"
          fill="rgba(255,255,255,0.16)"
        />
        <circle
          cx="222"
          cy="56"
          r="46"
          fill="rgba(255,255,255,0.06)"
        />
        <path
          d="M0 142 L68 92 L138 128 L208 78 L278 120 L320 98 L320 180 L0 180 Z"
          fill="rgba(12,12,18,0.58)"
        />
        <path
          d="M0 156 L92 118 L174 148 L256 112 L320 138 L320 180 L0 180 Z"
          fill="rgba(8,8,12,0.82)"
        />
        <g stroke="rgba(255,255,255,0.45)" strokeWidth="1.2">
          <line x1="48" y1="36" x2="78" y2="54" strokeDasharray="3 3" />
          <line x1="78" y1="54" x2="112" y2="42" strokeDasharray="3 3" />
        </g>
        <circle cx="48" cy="36" r="2.2" fill="#e9d5ff" />
        <circle cx="78" cy="54" r="2.8" fill="#c4b5fd" />
        <circle cx="112" cy="42" r="2" fill="#e9d5ff" />
      </svg>
      <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/55 backdrop-blur-xs text-[9.5px] font-medium tracking-[0.08em] uppercase text-[#e4e4ec]">
        {visualStyle}
      </div>
      <FrameIcon
        icon={frame.icon}
        className="absolute bottom-2.5 right-2.5 w-4 h-4 text-white/75"
      />
    </div>
  );
}

export default function ProductionStudio() {
  const {
    projects,
    activeProject,
    characters,
    setActiveProjectId,
    updateProduction,
    updateStoryboardFrame,
    generateAllStoryboardFrames,
    notify,
  } = useStoryVerse();
  const navigate = useNavigate();

  const prod = activeProject.production;
  const [selectedFrameId, setSelectedFrameId] = useState<string>(
    prod.frames[0]?.id ?? "",
  );
  const [editModalFrame, setEditModalFrame] = useState<StoryboardFrame | null>(
    null,
  );
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [rendering, setRendering] = useState(false);

  const selectedCast = useMemo(() => {
    const matched = characters.filter((c) =>
      prod.selectedCharacterIds.includes(c.id),
    );
    if (matched.length > 0) return matched;
    return characters
      .filter((c) => c.projectId === activeProject.id)
      .slice(0, 2);
  }, [characters, prod.selectedCharacterIds, activeProject.id]);

  const activeEpisode = activeProject.episodes[0];

  const handleGenerateStoryboard = () => {
    setGenerating(true);
    window.setTimeout(() => {
      generateAllStoryboardFrames(activeProject.id);
      setGenerating(false);
    }, 450);
  };

  const handleRenderVideo = () => {
    setRendering(true);
    updateProduction(activeProject.id, { videoStatus: "rendering" });
    window.setTimeout(() => {
      updateProduction(activeProject.id, {
        videoStatus: "ready",
        storyboardStatus: "ready",
      });
      setRendering(false);
      notify("AI video master rendered — ready in Distribution Centre!");
    }, 900);
  };

  const handleDownloadStoryboard = (format: "png" | "jpg" | "jpeg") => {
    exportStoryboardSheet(activeProject, prod.frames, format);
    notify(`Downloaded storyboard sheet as .${format.toUpperCase()}`);
    setDownloadOpen(false);
  };

  return (
    <div>
      <PageHeader
        eyebrow="WORKSPACE / PRODUCTION STUDIO"
        title="Bring every scene to life."
        subtitle="Set your visual direction, cast the scene, and review your storyboard before rendering."
        right={<span className="sv-step-pill">STEP 04 · PRODUCTION</span>}
      />

      {/* Top Toolbar */}
      <div className="sv-card px-5 py-3.5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <select
            value={activeProject.id}
            onChange={(e) => setActiveProjectId(e.target.value)}
            aria-label="Import script from project"
            className="bg-transparent text-[12px] font-semibold tracking-[0.1em] uppercase text-[#e4e4ec] focus:outline-none cursor-pointer"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#17171c] text-white">
                {p.title.toUpperCase()}
              </option>
            ))}
          </select>
          <span className="text-[#52525e] text-xs">/</span>
          <span className="text-[12px] font-semibold tracking-[0.1em] uppercase text-[#d4d4dc]">
            EPISODE {String(activeEpisode?.number ?? 1).padStart(2, "0")}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.09em] uppercase border ${
              prod.storyboardStatus === "ready"
                ? "bg-[#2563eb]/20 border-[#60a5fa]/40 text-[#93c5fd]"
                : "bg-[#23232c] border-[#3a3a46] text-[#b4b4c0]"
            }`}
          >
            {prod.storyboardStatus === "ready"
              ? "STORYBOARD READY"
              : "STORYBOARD DRAFT"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {prod.storyboardStatus === "ready" && (
            <>
              <button
                type="button"
                onClick={() => setDownloadOpen(true)}
                className="sv-btn-secondary py-2 px-3.5 text-[12.5px]"
              >
                <IconDownload className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={handleRenderVideo}
                disabled={rendering}
                className="sv-btn-secondary py-2 px-3.5 text-[12.5px] border-[#3b82f6]/50 text-[#bfdbfe]"
              >
                <IconFilm className="w-3.5 h-3.5" />
                <span>{rendering ? "Rendering..." : "Generate AI video"}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleGenerateStoryboard}
            disabled={generating}
            className="sv-btn-primary py-2 px-4 text-[13px]"
          >
            <IconSparkles className="w-4 h-4" />
            <span>
              {generating ? "Generating..." : "Generate storyboard"}
            </span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid lg:grid-cols-[296px_1fr] gap-5 items-start">
        {/* Production Settings */}
        <aside className="sv-card p-6 space-y-6">
          <h2 className="font-editorial text-[1.5rem] font-medium text-white">
            Production settings
          </h2>

          {/* Aspect Ratio */}
          <div>
            <span className="sv-eyebrow text-[10.5px] block mb-2.5">
              Aspect ratio
            </span>
            <div className="grid grid-cols-3 gap-2">
              {ASPECT_RATIOS.map((ratio) => {
                const active = prod.aspectRatio === ratio.id;
                return (
                  <button
                    key={ratio.id}
                    type="button"
                    onClick={() =>
                      updateProduction(activeProject.id, {
                        aspectRatio: ratio.id,
                      })
                    }
                    className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                      active
                        ? "bg-[#1e182e] border-[#9366ff]"
                        : "bg-[#131318] border-[#2a2a33] hover:border-[#3e3e4d]"
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-white">
                      {ratio.id}
                    </div>
                    <div className="text-[10.5px] text-[#8b8b98] mt-0.5">
                      {ratio.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visual Style */}
          <div>
            <span className="sv-eyebrow text-[10.5px] block mb-2.5">
              Visual style
            </span>
            <div className="space-y-2">
              {VISUAL_STYLES.map((style) => {
                const active = prod.visualStyle === style;
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() =>
                      updateProduction(activeProject.id, { visualStyle: style })
                    }
                    className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-[13px] transition-all cursor-pointer ${
                      active
                        ? "bg-[#1e182e] border-[#9366ff] text-white font-medium"
                        : "bg-[#131318] border-[#2a2a33] text-[#c7c7d2] hover:border-[#3e3e4d] hover:text-white"
                    }`}
                  >
                    <span>{style}</span>
                    {active && (
                      <IconCheckCircle className="w-4 h-4 text-[#c4b5fd]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Character Cast */}
          <div>
            <span className="sv-eyebrow text-[10.5px] block mb-2.5">
              Character cast
            </span>
            <div className="rounded-xl border border-[#2a2a33] bg-[#131318] p-4">
              <div className="text-[13px] font-medium text-white truncate">
                {selectedCast.length > 0
                  ? selectedCast.map((c) => c.name).join(" · ")
                  : "No characters selected"}
              </div>
              <div className="text-[11.5px] text-[#71717a] mt-0.5">
                {selectedCast.length}{" "}
                {selectedCast.length === 1 ? "character" : "characters"} selected
              </div>
              <Link
                to="/character-vault"
                className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#a78bfa] hover:text-[#c4b5fd] transition-colors"
              >
                <span>Manage in Character Vault</span>
                <IconArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Audio & Motion */}
          <div>
            <span className="sv-eyebrow text-[10.5px] block mb-2.5">
              Audio &amp; motion
            </span>
            <div className="space-y-2.5">
              <ToggleRow
                label="Generate dialogue audio"
                checked={prod.generateDialogueAudio}
                activeColor="bg-[#7c3aed]"
                onToggle={() =>
                  updateProduction(activeProject.id, {
                    generateDialogueAudio: !prod.generateDialogueAudio,
                  })
                }
              />
              <ToggleRow
                label="Enable lip-sync"
                checked={prod.enableLipSync}
                activeColor="bg-[#8b5cf6]"
                onToggle={() =>
                  updateProduction(activeProject.id, {
                    enableLipSync: !prod.enableLipSync,
                  })
                }
              />
              <ToggleRow
                label="Preserve scene continuity"
                checked={prod.preserveSceneContinuity}
                activeColor="bg-[#2563eb]"
                onToggle={() =>
                  updateProduction(activeProject.id, {
                    preserveSceneContinuity: !prod.preserveSceneContinuity,
                  })
                }
              />
            </div>
          </div>
        </aside>

        {/* Storyboard Grid */}
        <section>
          <div className="flex items-end justify-between gap-4 mb-4">
            <h2 className="font-editorial text-[1.5rem] font-medium text-white">
              Storyboard · Scene sequence
            </h2>
            <span className="sv-eyebrow text-[10.5px] tabular-nums">
              {String(prod.frames.length).padStart(2, "0")} FRAMES
            </span>
          </div>

          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {prod.frames.map((frame) => {
              const isSelected =
                frame.id === selectedFrameId ||
                (!selectedFrameId && frame.number === 1);

              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => {
                    setSelectedFrameId(frame.id);
                    setEditModalFrame({ ...frame });
                  }}
                  className={`group text-left rounded-2xl border overflow-hidden transition-all cursor-pointer bg-[#15151a] ${
                    isSelected
                      ? "border-[#9366ff] shadow-[0_0_0_1px_rgba(147,102,255,0.35)]"
                      : "border-[#2a2a33] hover:border-[#424252]"
                  }`}
                >
                  <div
                    className={`w-full aspect-[16/10] flex items-center justify-center transition-colors ${
                      isSelected
                        ? "bg-gradient-to-br from-[#231d32] to-[#131318]"
                        : "bg-[#121217]"
                    }`}
                  >
                    {frame.generated ? (
                      <GeneratedFrameArt
                        frame={frame}
                        visualStyle={prod.visualStyle}
                      />
                    ) : (
                      <FrameIcon
                        icon={frame.icon}
                        className={`w-8 h-8 transition-transform group-hover:scale-105 ${
                          isSelected ? "text-[#e9d5ff]" : "text-[#d4d4dc]"
                        }`}
                      />
                    )}
                  </div>

                  <div className="p-4 border-t border-[#22222c]">
                    <div className="text-[11px] font-semibold tracking-[0.09em] uppercase text-[#e4e4ec] leading-snug">
                      {frame.title}
                    </div>
                    <div className="text-[12px] text-[#8b8b98] mt-1">
                      {frame.shotType}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[12.5px] text-[#71717a]">
              Select a frame to edit its prompt, regenerate the image, or adjust
              the shot.
            </p>
            {prod.videoStatus === "ready" && (
              <button
                type="button"
                onClick={() => navigate("/distribution")}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#a78bfa] hover:text-white cursor-pointer shrink-0"
              >
                <span>Open in Distribution Centre</span>
                <IconArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Frame Editor Modal */}
      <Modal
        open={editModalFrame !== null}
        onClose={() => setEditModalFrame(null)}
        eyebrow="STORYBOARD FRAME"
        title={editModalFrame?.title ?? "Edit frame"}
        subtitle="Refine the visual direction prompt or regenerate this individual shot."
        maxWidthClass="max-w-lg"
      >
        {editModalFrame && (
          <div className="space-y-4">
            <div className="rounded-xl overflow-hidden border border-[#2a2a33] aspect-[16/9]">
              <GeneratedFrameArt
                frame={editModalFrame}
                visualStyle={prod.visualStyle}
              />
            </div>

            <div>
              <label className="sv-eyebrow text-[10px] block mb-1.5">
                Shot type
              </label>
              <input
                value={editModalFrame.shotType}
                onChange={(e) =>
                  setEditModalFrame({
                    ...editModalFrame,
                    shotType: e.target.value,
                  })
                }
                className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
              />
            </div>

            <div>
              <label className="sv-eyebrow text-[10px] block mb-1.5">
                Visual prompt
              </label>
              <textarea
                rows={4}
                value={editModalFrame.prompt}
                onChange={(e) =>
                  setEditModalFrame({
                    ...editModalFrame,
                    prompt: e.target.value,
                  })
                }
                className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-sm leading-relaxed text-white focus:outline-none focus:border-[#8b5cf6]"
              />
            </div>

            <div className="pt-3 border-t border-[#262630] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const nextHue = (editModalFrame.seedHue + 47) % 360;
                  setEditModalFrame({
                    ...editModalFrame,
                    seedHue: nextHue,
                    generated: true,
                  });
                  updateStoryboardFrame(activeProject.id, editModalFrame.id, {
                    seedHue: nextHue,
                    generated: true,
                  });
                  notify(`Regenerated ${editModalFrame.title}`);
                }}
                className="sv-btn-secondary py-2 px-3.5 text-xs"
              >
                <IconSparkles className="w-3.5 h-3.5 text-[#c4b5fd]" />
                <span>Regenerate frame</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditModalFrame(null)}
                  className="sv-btn-secondary py-2 px-4 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateStoryboardFrame(activeProject.id, editModalFrame.id, {
                      shotType: editModalFrame.shotType,
                      prompt: editModalFrame.prompt,
                      generated: true,
                    });
                    notify("Saved storyboard frame updates");
                    setEditModalFrame(null);
                  }}
                  className="sv-btn-primary py-2 px-5 text-xs"
                >
                  Save frame
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Download Format Modal */}
      <Modal
        open={downloadOpen}
        onClose={() => setDownloadOpen(false)}
        eyebrow="EXPORT STORYBOARD"
        title="Download storyboard sheet"
        subtitle="Export a composite image grid containing all frames for review or sign-off."
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-2.5">
          {(["png", "jpg", "jpeg"] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => handleDownloadStoryboard(fmt)}
              className="w-full flex items-center justify-between p-3.5 rounded-xl border border-[#2a2a33] bg-[#141419] hover:border-[#7c3aed] hover:bg-[#1c172a] text-sm font-medium text-white cursor-pointer"
            >
              <span>Download .{fmt.toUpperCase()}</span>
              <IconDownload className="w-4 h-4 text-[#a78bfa]" />
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

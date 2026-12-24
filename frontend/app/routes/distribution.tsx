import { useState } from "react";
import type { Route } from "./+types/distribution";
import { PageHeader } from "~/components/app-shell";
import {
  IconArrowRight,
  IconCalendar,
  IconCheckCircle,
  IconDownload,
  IconPlay,
} from "~/components/icons";
import { Modal } from "~/components/modal";
import { useStoryVerse } from "~/context/storyverse-context";
import type { PublishMode, SocialChannel, WeekDay } from "~/data/seed";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Distribution Centre — Story Verse" },
    {
      name: "description",
      content: "Connect social channels, publish episodes, and automate weekly release schedules.",
    },
  ];
}

const WEEK_DAYS: WeekDay[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const PUBLISH_MODES: {
  id: PublishMode;
  title: string;
  desc: string;
}[] = [
  {
    id: "single",
    title: "Single episode",
    desc: "Publish the selected video now.",
  },
  {
    id: "full-series",
    title: "Full series",
    desc: "Publish all approved episodes.",
  },
  {
    id: "schedule",
    title: "Schedule releases",
    desc: "Choose a weekly day and time.",
  },
];

export default function DistributionCentre() {
  const {
    activeProject,
    channels,
    schedule,
    toggleChannelConnection,
    updateSchedule,
    publishEpisodes,
    notify,
  } = useStoryVerse();

  const [selectedMode, setSelectedMode] = useState<PublishMode>(schedule.mode);
  const [selectedDay, setSelectedDay] = useState<WeekDay>(schedule.day);
  const [timeInput, setTimeInput] = useState(
    `${schedule.time} ${schedule.timezone}`,
  );
  const [channelModal, setChannelModal] = useState<SocialChannel | null>(null);
  const [handleDraft, setHandleDraft] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);

  const firstEp = activeProject.episodes[0];
  const connectedChannels = channels.filter((c) => c.connected);

  const handleSaveSchedule = () => {
    const parts = timeInput.trim().split(/\s+/);
    const time = parts[0] || "18:00";
    const timezone = parts.slice(1).join(" ") || "IST";
    updateSchedule({
      day: selectedDay,
      time,
      timezone,
      savedAt: new Date().toISOString(),
    });
    notify(`Saved weekly release schedule: ${selectedDay} at ${time} ${timezone}`);
  };

  const handleOpenChannel = (channel: SocialChannel) => {
    setChannelModal(channel);
    setHandleDraft(channel.handle || `@storyverse.${channel.id}`);
  };

  const handleConfirmPublish = () => {
    const epNumbers =
      selectedMode === "single"
        ? [firstEp?.number ?? 1]
        : activeProject.episodes.map((e) => e.number);
    updateSchedule({ mode: selectedMode, day: selectedDay });
    publishEpisodes(selectedMode, epNumbers);
    setPublishConfirmOpen(false);
  };

  const handleDownloadVideo = () => {
    const summary = [
      `STORY VERSE — VIDEO MASTER PACKAGE`,
      `Project: ${activeProject.title}`,
      `Episode: ${String(firstEp?.number ?? 1).padStart(2, "0")} · ${firstEp?.title ?? "Pilot"}`,
      `Specs: ${activeProject.production.videoDuration} · ${activeProject.production.videoResolution} · ${activeProject.production.aspectRatio} · MP4`,
      `Style: ${activeProject.production.visualStyle}`,
    ].join("\n");
    const blob = new Blob([summary], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProject.id}-ep01-master-manifest.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Downloaded episode master export package");
  };

  return (
    <div>
      <PageHeader
        eyebrow="WORKSPACE / DISTRIBUTION CENTRE"
        title="Take your story to the world."
        subtitle="Connect your channels, publish episodes, or plan a release schedule."
        right={<span className="sv-step-pill">STEP 05 · PUBLISH</span>}
      />

      {/* Ready to Publish Banner */}
      <section className="sv-card px-5 sm:px-6 py-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="w-12 h-12 rounded-full bg-gradient-to-br from-[#9366ff] to-[#6d28d9] flex items-center justify-center text-white shrink-0 shadow-lg shadow-[#7c3aed]/30 hover:brightness-110 transition cursor-pointer"
            aria-label="Preview episode video"
          >
            <IconPlay className="w-5 h-5 translate-x-[1px]" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[14px] font-semibold tracking-[0.09em] uppercase text-white truncate">
                {activeProject.title.toUpperCase()}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#1d4ed8] text-[10px] font-semibold tracking-[0.08em] uppercase text-[#eff6ff]">
                READY TO PUBLISH
              </span>
            </div>
            <p className="text-[12.5px] text-[#8b8b98] mt-1 truncate">
              Episode {String(firstEp?.number ?? 1).padStart(2, "0")} ·{" "}
              {firstEp?.title ?? "The map awakens"} ·{" "}
              {activeProject.production.videoDuration} ·{" "}
              {activeProject.production.videoResolution} ·{" "}
              {activeProject.production.aspectRatio} · MP4
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadVideo}
          className="sv-btn-secondary py-2 px-4 text-[13px] shrink-0"
        >
          <IconDownload className="w-4 h-4" />
          <span>Download video</span>
        </button>
      </section>

      {/* Main Grid */}
      <div className="grid lg:grid-cols-[0.95fr_1.4fr] gap-5 items-start">
        {/* Connected Channels */}
        <section className="sv-card p-6">
          <h2 className="font-editorial text-[1.5rem] font-medium text-white">
            Connected channels
          </h2>
          <p className="text-[13px] text-[#8b8b98] mt-1">
            Manage the accounts you can publish to.
          </p>

          <div className="mt-5 space-y-3">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between gap-3 p-4 rounded-xl border border-[#2a2a33] bg-[#131318]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-[11px] font-bold tracking-wider text-white shrink-0"
                    style={{
                      backgroundColor: ch.connected ? ch.color : "#2d2d37",
                    }}
                  >
                    {ch.code}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-white">
                      {ch.name}
                    </div>
                    <div
                      className={`text-[11.5px] mt-0.5 truncate ${
                        ch.connected ? "text-[#34d399]" : "text-[#71717a]"
                      }`}
                    >
                      {ch.connected
                        ? ch.id === "youtube"
                          ? "Channel connected"
                          : "Account connected"
                        : "Connect an account"}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenChannel(ch)}
                  className="text-[12px] font-medium text-[#a78bfa] hover:text-white transition-colors shrink-0 cursor-pointer"
                >
                  {ch.connected ? "Manage →" : "Connect →"}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Right Stack */}
        <div className="space-y-5">
          {/* Publish Mode Card */}
          <section className="sv-card p-6">
            <h2 className="font-editorial text-[1.5rem] font-medium text-white">
              Choose how to publish
            </h2>

            <div className="mt-4 space-y-3">
              {PUBLISH_MODES.map((mode) => {
                const active = selectedMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setSelectedMode(mode.id)}
                    className={`w-full flex items-center justify-between gap-4 p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? "bg-[#1e182e] border-[#9366ff]"
                        : "bg-[#131318] border-[#2a2a33] hover:border-[#3e3e4d]"
                    }`}
                  >
                    <div>
                      <div className="text-[14px] font-semibold text-white">
                        {mode.title}
                      </div>
                      <div className="text-[12.5px] text-[#8b8b98] mt-0.5">
                        {mode.desc}
                      </div>
                    </div>

                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active ? "border-[#c4b5fd]" : "border-[#525260]"
                      }`}
                    >
                      {active && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#c4b5fd]" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (connectedChannels.length === 0) {
                    notify("Connect at least one social channel first", "info");
                    return;
                  }
                  setPublishConfirmOpen(true);
                }}
                className="sv-btn-primary px-5 py-2.5 text-[13.5px]"
              >
                <span>Continue to publishing</span>
                <IconArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* Release Schedule Card */}
          <section className="sv-card p-6">
            <h2 className="font-editorial text-[1.5rem] font-medium text-white">
              Your release schedule
            </h2>
            <p className="text-[13px] text-[#8b8b98] mt-1">
              Set a repeat day and time for your episodic releases.
            </p>

            <div className="mt-5">
              <span className="sv-eyebrow text-[10.5px] block mb-2.5">
                Release day
              </span>
              <div className="flex flex-wrap gap-2">
                {WEEK_DAYS.map((day) => {
                  const active = selectedDay === day;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#2563eb] border-[#60a5fa] text-white"
                          : "bg-[#1a1a22] border-[#2e2e39] text-[#b4b4c0] hover:text-white"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <label
                htmlFor="release-time"
                className="sv-eyebrow text-[10.5px] block mb-2"
              >
                Time
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  id="release-time"
                  type="text"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  className="w-full sm:w-44 rounded-lg bg-[#0d0d11] border border-[#2f2f3c] focus:border-[#3b82f6] focus:outline-none px-3.5 py-2 text-[13px] font-mono text-white"
                />
                <button
                  type="button"
                  onClick={handleSaveSchedule}
                  className="sv-btn-secondary py-2 px-5 text-[13px] shrink-0"
                >
                  Save schedule
                </button>
              </div>
            </div>

            {schedule.publishedEpisodes.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#24242d] flex items-center gap-2 text-xs text-[#34d399]">
                <IconCheckCircle className="w-4 h-4 shrink-0" />
                <span>
                  {schedule.publishedEpisodes.length} episode(s) queued/published
                  on {connectedChannels.map((c) => c.name).join(", ")}.
                </span>
              </div>
            )}
          </section>
        </div>
      </div>

      <p className="mt-6 text-[12px] text-[#71717a]">
        Publishing uses each platform&apos;s official account connection and
        permissions.
      </p>

      {/* Channel Connect / Manage Modal */}
      <Modal
        open={channelModal !== null}
        onClose={() => setChannelModal(null)}
        eyebrow="SOCIAL INTEGRATION"
        title={
          channelModal
            ? `${channelModal.connected ? "Manage" : "Connect"} ${channelModal.name}`
            : ""
        }
        subtitle="Authorize your target handle for single, batch, or scheduled publishing."
        maxWidthClass="max-w-md"
      >
        {channelModal && (
          <div className="space-y-4">
            <div>
              <label className="sv-eyebrow text-[10px] block mb-1.5">
                Channel / account handle
              </label>
              <input
                value={handleDraft}
                onChange={(e) => setHandleDraft(e.target.value)}
                placeholder={`@storyverse.${channelModal.id}`}
                className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#262630]">
              {channelModal.connected ? (
                <button
                  type="button"
                  onClick={() => {
                    toggleChannelConnection(channelModal.id);
                    notify(`Disconnected ${channelModal.name}`, "info");
                    setChannelModal(null);
                  }}
                  className="text-xs font-medium text-[#f87171] hover:underline cursor-pointer"
                >
                  Disconnect account
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChannelModal(null)}
                  className="sv-btn-secondary py-2 px-4 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleChannelConnection(channelModal.id, handleDraft.trim());
                    notify(`Connected ${channelModal.name} (${handleDraft.trim()})`);
                    setChannelModal(null);
                  }}
                  className="sv-btn-primary py-2 px-5 text-xs"
                >
                  {channelModal.connected ? "Save handle" : "Connect account"}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Video Preview Modal */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        eyebrow={`${activeProject.title.toUpperCase()} · MASTER PREVIEW`}
        title={`Episode ${String(firstEp?.number ?? 1).padStart(2, "0")} — ${firstEp?.title ?? "Pilot"}`}
        subtitle={`${activeProject.production.videoDuration} · ${activeProject.production.videoResolution} · ${activeProject.production.aspectRatio} · Audio + Lip-Sync`}
        maxWidthClass="max-w-2xl"
      >
        <div className="rounded-xl overflow-hidden border border-[#2a2a33] aspect-video bg-gradient-to-br from-[#281b44] via-[#131420] to-[#0a0a0f] flex flex-col items-center justify-center p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-[#7c3aed]/25 border border-[#9366ff]/60 flex items-center justify-center text-[#e9d5ff] mb-4">
            <IconPlay className="w-7 h-7 translate-x-[2px]" />
          </div>
          <div className="font-editorial text-2xl text-white">
            {activeProject.title}
          </div>
          <p className="text-xs text-[#a1a1aa] mt-2 max-w-sm">
            Final rendered MP4 preview placeholder. Connect a video rendering
            backend to stream live playback with synced dialogue audio.
          </p>
          <div className="mt-5 w-full max-w-sm h-1.5 rounded-full bg-[#2a2a36] overflow-hidden">
            <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#8b5cf6] to-[#3b82f6]" />
          </div>
        </div>
      </Modal>

      {/* Publish Confirmation Modal */}
      <Modal
        open={publishConfirmOpen}
        onClose={() => setPublishConfirmOpen(false)}
        eyebrow="PUBLISH SUMMARY"
        title={
          selectedMode === "schedule"
            ? "Schedule weekly releases"
            : selectedMode === "full-series"
              ? "Publish full series"
              : "Publish single episode"
        }
        subtitle={`Destinations: ${connectedChannels.map((c) => c.name).join(", ")}`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="sv-card-inner p-4 space-y-2 text-xs text-[#c7c7d2]">
            <div className="flex items-center gap-2 text-white font-medium">
              <IconCalendar className="w-4 h-4 text-[#a78bfa]" />
              <span>
                {selectedMode === "schedule"
                  ? `Episode 01 live now, remaining episodes every ${selectedDay} at ${timeInput}`
                  : selectedMode === "full-series"
                    ? `All ${activeProject.episodes.length} episodes queued for immediate upload`
                    : `Episode ${String(firstEp?.number ?? 1).padStart(2, "0")} publishing immediately`}
              </span>
            </div>
            <p className="text-[#8b8b98] leading-relaxed">
              Connected channels:{" "}
              {connectedChannels.map((c) => `${c.name} (${c.handle})`).join(" · ")}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setPublishConfirmOpen(false)}
              className="sv-btn-secondary py-2 px-4 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmPublish}
              className="sv-btn-primary py-2 px-5 text-xs"
            >
              Confirm &amp; publish
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

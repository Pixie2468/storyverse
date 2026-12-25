import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { Route } from "./+types/story-creation";
import { PageHeader } from "~/components/app-shell";
import {
  IconArrowRight,
  IconCheckCircle,
  IconSparkles,
  IconWand,
} from "~/components/icons";
import { useStoryVerse } from "~/context/storyverse-context";
import {
  ALL_GENRES,
  type EpisodeDuration,
  type Genre,
  type StoryFormat,
  type StoryLanguage,
} from "~/data/seed";
import {
  createStory,
  generateOutline,
  generateStoryIdea,
  listEpisodesApi,
  enhancePrompt as enhancePromptApi,
  mapBackendStoryToProject,
  parseCustomDurationSeconds,
} from "~/utils/api";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Story Creation — Story Verse" },
    {
      name: "description",
      content: "Shape your story idea, genre, format, and language before generating scripts.",
    },
  ];
}

const EPISODE_COUNTS = [2, 4, 6, 8, 10];
const DURATIONS: EpisodeDuration[] = [
  "1-3 min",
  "3-5 min",
  "5-10 min",
  "10-12 min",
  "Custom",
];

const LANGUAGES: { id: StoryLanguage; label: string; native?: string }[] = [
  { id: "English", label: "English" },
  { id: "Hindi", label: "Hindi", native: "हिन्दी" },
  { id: "Gujarati", label: "Gujarati", native: "ગુજરાતી" },
];

const NEXT_STEPS = [
  { num: "01", text: "AI builds your synopsis" },
  { num: "02", text: "Review plots & subplots" },
  { num: "03", text: "Approve your story outline" },
  { num: "04", text: "Move into Script Studio" },
];

export default function StoryCreation() {
  const {
    upsertProject,
    backendConnected,
    draftDraftIdea,
    clearTemplatePrefill,
    notify,
  } = useStoryVerse();
  const navigate = useNavigate();

  const [prompt, setPrompt] = useState(
    "A young cartographer discovers that the stars are moving to reveal a hidden map...",
  );
  const [title, setTitle] = useState("");
  const [enhancedPromptText, setEnhancedPromptText] = useState<string | null>(null);
  const [seedKeyword, setSeedKeyword] = useState<string | null>(null);
  const [previousPrompt, setPreviousPrompt] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [showKeywordBar, setShowKeywordBar] = useState(false);
  const [genre, setGenre] = useState<Genre>("Fantasy");
  const [format, setFormat] = useState<StoryFormat>("episodic");
  const [episodeCount, setEpisodeCount] = useState<number>(2);
  const [duration, setDuration] = useState<EpisodeDuration>("1-3 min");
  const [customDuration, setCustomDuration] = useState("15 min");
  const [language, setLanguage] = useState<StoryLanguage>("English");
  const [enhancing, setEnhancing] = useState(false);
  const [generatingIdea, setGeneratingIdea] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!draftDraftIdea) return;
    if (draftDraftIdea.prompt) setPrompt(draftDraftIdea.prompt);
    if (draftDraftIdea.genre) setGenre(draftDraftIdea.genre);
    if (draftDraftIdea.format) setFormat(draftDraftIdea.format);
    if (draftDraftIdea.episodeCount) setEpisodeCount(draftDraftIdea.episodeCount);
    if (draftDraftIdea.duration) setDuration(draftDraftIdea.duration);
    clearTemplatePrefill();
  }, [draftDraftIdea, clearTemplatePrefill]);

  const handleEnhance = async () => {
    const trimmed = prompt.trim();
    if (trimmed.length < 3) {
      setErrorMsg("Enter a short story idea before enhancing it.");
      return;
    }
    setErrorMsg(null);
    setEnhancing(true);
    try {
      const result = await enhancePromptApi({
        prompt: trimmed,
        genre,
        format,
        episode_count: format === "single" ? 1 : episodeCount,
        target_duration_seconds: parseCustomDurationSeconds(duration, customDuration),
        language,
      });
      setPreviousPrompt(prompt);
      setPrompt(result.enhanced_prompt);
      setEnhancedPromptText(result.enhanced_prompt);
      if (!title.trim() && result.title_suggestion) {
        setTitle(result.title_suggestion);
      }
      notify("Prompt enhanced with Gemini AI");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to enhance prompt.";
      setErrorMsg(msg);
      notify(msg, "info");
    } finally {
      setEnhancing(false);
    }
  };

  const handleGenerateFromKeyword = async () => {
    const kw = keyword.trim();
    if (!kw) return;
    setErrorMsg(null);
    setGeneratingIdea(true);
    try {
      const result = await generateStoryIdea({
        keyword: kw,
        genre,
        format,
        episode_count: format === "single" ? 1 : episodeCount,
        language,
      });
      setPreviousPrompt(prompt);
      setSeedKeyword(kw);
      setTitle(result.title);
      setPrompt(result.idea);
      setEnhancedPromptText(null);
      setShowKeywordBar(false);
      setKeyword("");
      notify(`Generated "${result.title}" from your keyword`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate idea.";
      setErrorMsg(msg);
      notify(msg, "info");
    } finally {
      setGeneratingIdea(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      setErrorMsg("Please enter a short story idea first.");
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const targetSeconds = parseCustomDurationSeconds(duration, customDuration);
      const created = await createStory({
        title: title.trim() || undefined,
        seed_keyword: seedKeyword || undefined,
        user_prompt: trimmedPrompt,
        enhanced_prompt: enhancedPromptText || undefined,
        genre,
        format,
        episode_count: format === "single" ? 1 : episodeCount,
        duration_preset: duration === "Custom" ? "custom" : duration,
        target_duration_seconds: targetSeconds,
        language,
      });
      const outline = await generateOutline(created.id);
      const episodes = await listEpisodesApi(created.id);
      const merged = mapBackendStoryToProject(
        {
          ...created,
          status: outline.status,
          synopsis: outline.synopsis,
          main_plots: outline.main_plots,
          sub_plots: outline.sub_plots,
          character_arcs: outline.character_arcs,
          episode_plans: outline.episode_plans,
          outline_approved_at: outline.outline_approved_at,
        },
        episodes,
      );
      upsertProject(merged, true);
      notify(`Created "${merged.title}" & generated outline draft`);
      navigate("/script-studio");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not create story and outline draft.";
      setErrorMsg(msg);
      notify(msg, "info");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="WORKSPACE / CHAPTER DETAILS"
        title="Chapter details"
        subtitle="Give your idea a direction. We'll help you build the world around it."
        right={<span className="sv-step-pill">STEP 01 OF 05</span>}
      />

      <form
        onSubmit={handleSubmit}
        className="grid lg:grid-cols-[1.65fr_0.92fr] gap-5 items-start"
      >
        {/* Left Main Card */}
        <section className="sv-card p-6 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-editorial text-[1.65rem] font-medium text-white leading-tight">
                The story brief
              </h2>
              <p className="text-[13px] text-[#8b8b98] mt-1">
                Start with a spark. You can refine everything later.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowKeywordBar((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#c4b5fd] hover:text-white px-3 py-1.5 rounded-lg border border-[#352c4b] bg-[#1e182d] transition-colors cursor-pointer"
            >
              <IconWand className="w-3.5 h-3.5" />
              <span>AI idea from keyword</span>
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#7f1d1d] bg-[#2a1215] px-4 py-3 text-[13px] text-[#fca5a5]">
              {errorMsg}
            </div>
          )}

          {backendConnected === false && (
            <div className="rounded-xl border border-[#713f12] bg-[#261b0b] px-4 py-3 text-[12.5px] text-[#fcd34d]">
              Backend API is not reachable right now. Start the FastAPI server on port 8001 to generate AI ideas and drafts.
            </div>
          )}

          {showKeywordBar && (
            <div className="flex flex-col sm:flex-row gap-2.5 p-3.5 rounded-xl border border-[#4c3a7a] bg-[#161321]">
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleGenerateFromKeyword();
                  }
                }}
                placeholder="Enter a keyword (e.g. lost lighthouse, time loop, desert ship)..."
                className="flex-1 bg-[#0d0d12] border border-[#2f2f3c] rounded-lg px-3 py-2 text-sm text-white placeholder-[#71717a] focus:outline-none focus:border-[#8b5cf6]"
              />
              <button
                type="button"
                onClick={() => void handleGenerateFromKeyword()}
                disabled={generatingIdea}
                className="sv-btn-primary text-xs px-4 py-2 disabled:opacity-60"
              >
                {generatingIdea ? "Generating..." : "Generate idea"}
              </button>
            </div>
          )}

          {/* Optional Title */}
          <div>
            <label
              htmlFor="story-title"
              className="sv-eyebrow block text-[#a1a1aa] mb-2"
            >
              Story title (optional)
            </label>
            <input
              id="story-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Leave blank to auto-generate a title"
              className="w-full rounded-xl bg-[#0d0d11] border border-[#2a2a33] focus:border-[#8b5cf6] focus:outline-none px-4 py-2.5 text-[14px] text-[#f4f4f6] placeholder-[#646470]"
            />
          </div>

          {/* Prompt */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="story-prompt"
                className="sv-eyebrow block text-[#a1a1aa]"
              >
                What&apos;s your story about?
              </label>
              {previousPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    setPrompt(previousPrompt);
                    setPreviousPrompt(null);
                  }}
                  className="text-[11.5px] text-[#a78bfa] hover:underline cursor-pointer"
                >
                  Restore previous
                </button>
              )}
            </div>
            <textarea
              id="story-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              placeholder="A young cartographer discovers that the stars are moving to reveal a hidden map..."
              className="w-full rounded-xl bg-[#0d0d11] border border-[#2a2a33] focus:border-[#8b5cf6] focus:outline-none p-4 text-[14.5px] leading-relaxed text-[#f4f4f6] placeholder-[#646470] resize-y"
            />
            <p className="text-[12px] text-[#71717a] mt-2">
              Tip: include a character, a conflict, or a world you want to
              explore.
            </p>
          </div>

          {/* Genre */}
          <div>
            <span className="sv-eyebrow block text-[#a1a1aa] mb-2.5">
              Choose a genre
            </span>
            <div className="flex flex-wrap gap-2">
              {ALL_GENRES.map((item) => {
                const active = genre === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setGenre(item)}
                    className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#7c3aed] border-[#9f75ff] text-white shadow-sm shadow-[#7c3aed]/40"
                        : "bg-[#1a1a22] border-[#2e2e39] text-[#c7c7d2] hover:border-[#4b4b5d] hover:text-white"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format */}
          <div>
            <span className="sv-eyebrow block text-[#a1a1aa] mb-2.5">
              Story format
            </span>
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormat("single")}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  format === "single"
                    ? "bg-[#1e182e] border-[#9366ff]"
                    : "bg-[#141419] border-[#2a2a33] hover:border-[#3f3f4e]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14.5px] font-semibold text-white">
                    Single story
                  </span>
                  {format === "single" && (
                    <IconCheckCircle className="w-4 h-4 text-[#c4b5fd]" />
                  )}
                </div>
                <p className="text-[12.5px] text-[#8b8b98] mt-1">
                  One complete narrative
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFormat("episodic")}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  format === "episodic"
                    ? "bg-[#1e182e] border-[#9366ff]"
                    : "bg-[#141419] border-[#2a2a33] hover:border-[#3f3f4e]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14.5px] font-semibold text-white">
                    Episodic series
                  </span>
                  {format === "episodic" && (
                    <IconCheckCircle className="w-4 h-4 text-[#c4b5fd]" />
                  )}
                </div>
                <p className="text-[12.5px] text-[#8b8b98] mt-1">
                  Build a story across episodes
                </p>
              </button>
            </div>
          </div>

          {/* Episodes & Duration */}
          <div className="grid sm:grid-cols-2 gap-5 pt-1">
            {format === "episodic" && (
              <div>
                <span className="sv-eyebrow block text-[#a1a1aa] mb-2.5">
                  Number of episodes
                </span>
                <div className="flex flex-wrap gap-2">
                  {EPISODE_COUNTS.map((num) => {
                    const active = episodeCount === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setEpisodeCount(num)}
                        className={`w-10 h-8 rounded-full text-[12.5px] font-medium border transition-colors cursor-pointer tabular-nums ${
                          active
                            ? "bg-[#7c3aed] border-[#9f75ff] text-white"
                            : "bg-[#18181f] border-[#2e2e39] text-[#b4b4c0] hover:border-[#4b4b5d] hover:text-white"
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={format === "single" ? "sm:col-span-2" : ""}>
              <span className="sv-eyebrow block text-[#a1a1aa] mb-2.5">
                Episode duration
              </span>
              <div className="flex flex-wrap gap-2">
                {DURATIONS.map((item) => {
                  const active = duration === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setDuration(item)}
                      className={`px-3 h-8 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#2563eb] border-[#60a5fa] text-white"
                          : "bg-[#18181f] border-[#2e2e39] text-[#b4b4c0] hover:border-[#4b4b5d] hover:text-white"
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
              {duration === "Custom" && (
                <input
                  type="text"
                  value={customDuration}
                  onChange={(e) => setCustomDuration(e.target.value)}
                  placeholder="e.g. 15 min or 90 sec"
                  className="mt-2.5 w-48 rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
                />
              )}
            </div>
          </div>

          {/* Language */}
          <div>
            <span className="sv-eyebrow block text-[#a1a1aa] mb-2.5">
              Story language
            </span>
            <div className="grid grid-cols-3 gap-3">
              {LANGUAGES.map((lang) => {
                const active = language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setLanguage(lang.id)}
                    className={`flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? "bg-[#1e182e] border-[#9366ff]"
                        : "bg-[#141419] border-[#2a2a33] hover:border-[#3f3f4e]"
                    }`}
                  >
                    <span className="text-[13.5px] font-medium text-white truncate">
                      {lang.label}
                    </span>
                    {active ? (
                      <IconCheckCircle className="w-4 h-4 text-[#c4b5fd] shrink-0" />
                    ) : lang.native ? (
                      <span className="text-[12px] text-[#71717a] shrink-0">
                        {lang.native}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="text-[12px] text-[#71717a] mt-2">
              Your story outline and script will be generated in this language.
            </p>
          </div>

          {/* Submit */}
          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="sv-btn-primary px-6 py-2.5 disabled:opacity-60"
            >
              <span>
                {submitting
                  ? "Creating story & outline..."
                  : "Generate story direction"}
              </span>
              <IconArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Right Sidebar Cards */}
        <aside className="space-y-4">
          <div className="sv-card p-6">
            <p className="sv-eyebrow text-[10.5px] text-[#a78bfa]">
              Your creative partner
            </p>
            <h3 className="font-editorial text-[1.45rem] font-medium text-white mt-2 leading-tight">
              From idea to story world
            </h3>
            <p className="text-[13px] leading-relaxed text-[#a1a1aa] mt-2.5">
              STORY VERSE can help you shape a compelling premise before you
              write a single scene.
            </p>
          </div>

          <div className="rounded-2xl border border-[#3a3052] bg-gradient-to-b from-[#211a30] to-[#17161e] p-6">
            <p className="sv-eyebrow text-[10.5px] text-[#c4b5fd]">
              Prompt booster
            </p>
            <h3 className="font-editorial text-[1.35rem] font-medium text-white mt-2 leading-tight">
              Make your idea richer
            </h3>
            <p className="text-[13px] leading-relaxed text-[#a1a1aa] mt-2.5">
              Add a central character, a difficult choice, and a surprising
              consequence to give your story momentum.
            </p>
            <button
              type="button"
              onClick={handleEnhance}
              disabled={enhancing}
              className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#4a3e68] bg-[#2a233b] hover:bg-[#342b4a] text-[13px] font-medium text-white transition-colors cursor-pointer disabled:opacity-60"
            >
              <IconSparkles className="w-4 h-4 text-[#c4b5fd]" />
              <span>{enhancing ? "Enhancing..." : "Enhance my prompt"}</span>
            </button>
          </div>

          <div className="sv-card p-6">
            <p className="sv-eyebrow text-[10.5px]">What happens next</p>
            <ol className="mt-4 space-y-2.5">
              {NEXT_STEPS.map((step) => (
                <li
                  key={step.num}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg border border-[#262630] bg-[#131318]"
                >
                  <span className="text-[11px] font-mono text-[#71717a]">
                    {step.num}
                  </span>
                  <span className="text-[13px] text-[#d4d4dc]">{step.text}</span>
                </li>
              ))}
            </ol>
            <p className="text-[12px] leading-relaxed text-[#71717a] mt-4">
              Your idea stays yours. You approve every major creative step.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}

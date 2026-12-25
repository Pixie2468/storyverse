import type {
  AspectRatio,
  EpisodeDuration,
  EpisodeScript,
  Genre,
  ScriptScene,
  StoryFormat,
  StoryLanguage,
  StoryProject,
  StoryboardFrame,
  VisualStyle,
} from "~/data/seed";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8001"
).replace(/\/+$/, "");

const API_V1 = `${API_BASE_URL}/api/v1`;

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code = "api_error", details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_V1}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    throw new ApiError(
      `Cannot reach StoryVerse backend at ${API_BASE_URL}. Make sure the API server is running.`,
      0,
      "network_error",
      err,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errObj =
      body && typeof body === "object" && "error" in body
        ? (body as { error?: { code?: string; message?: string; details?: unknown } }).error
        : undefined;
    throw new ApiError(
      errObj?.message || `Request failed with status ${response.status}.`,
      response.status,
      errObj?.code || "http_error",
      errObj?.details,
    );
  }

  return body as T;
}

// ---------------------------------------------------------------------------
// Backend DTO types
// ---------------------------------------------------------------------------

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface BackendStoryIdeaResponse {
  job_id: string;
  title: string;
  idea: string;
  logline: string;
  visual_hook: string;
  genre: string;
  format: StoryFormat;
  language: string;
}

export interface BackendPromptEnhanceResponse {
  job_id: string;
  original_prompt: string;
  enhanced_prompt: string;
  title_suggestion: string;
  improvements: string[];
  story_id: string | null;
}

export interface BackendDialogueLine {
  speaker: string;
  line: string;
  direction?: string | null;
}

export interface BackendScriptScene {
  scene_number: number;
  title: string;
  slugline: string;
  estimated_duration_seconds: number;
  action_opening: string;
  dialogue: BackendDialogueLine[];
  action_closing: string;
}

export interface BackendEpisode {
  id: string;
  story_id: string;
  episode_number: number;
  title: string | null;
  script_text: string | null;
  script_scenes: BackendScriptScene[] | null;
  follow_cta: string | null;
  follow_cta_enabled: boolean;
  continuity_state: Record<string, unknown> | null;
  continuity_valid: boolean | null;
  continuity_notes: string | null;
  target_duration_seconds: number;
  estimated_duration_seconds?: number;
  dialogue_words?: number;
  total_words?: number;
  status: string;
  script_approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BackendEpisodeBrief {
  id: string;
  episode_number: number;
  title: string | null;
  target_duration_seconds: number;
  status: string;
  continuity_valid: boolean | null;
  script_approved_at: string | null;
}

export interface BackendStorySummary {
  id: string;
  title: string;
  seed_keyword: string | null;
  genre: string;
  format: StoryFormat;
  episode_count: number;
  duration_preset: string | null;
  target_duration_seconds: number;
  language: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface BackendStory extends BackendStorySummary {
  user_prompt: string | null;
  enhanced_prompt: string | null;
  synopsis: string | null;
  main_plots: string[] | null;
  sub_plots: string[] | null;
  character_arcs: { name: string; arc: string }[] | null;
  episode_plans:
    | {
        episode_number: number;
        title: string;
        summary: string;
        cliffhanger_or_ending: string;
      }[]
    | null;
  outline_approved_at: string | null;
  episodes: BackendEpisodeBrief[];
}

export interface BackendOutlineResponse {
  story_id: string;
  job_id: string | null;
  status: string;
  synopsis: string | null;
  main_plots: string[] | null;
  sub_plots: string[] | null;
  character_arcs: { name: string; arc: string }[] | null;
  episode_plans:
    | {
        episode_number: number;
        title: string;
        summary: string;
        cliffhanger_or_ending: string;
      }[]
    | null;
  outline_approved_at: string | null;
}

export interface BackendEpisodeGenerationResponse {
  job_id: string;
  episode: BackendEpisode;
  continuity_issues: string[];
}

export interface BackendContinuityValidateResponse {
  job_id: string;
  episode_id: string;
  episode_number: number;
  valid: boolean;
  notes: string;
  issues: string[];
}

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

export function generateStoryIdea(payload: {
  keyword: string;
  genre: Genre;
  format: StoryFormat;
  episode_count?: number;
  language: StoryLanguage;
}) {
  return apiFetch<BackendStoryIdeaResponse>("/stories/ideas/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function enhancePrompt(payload: {
  prompt: string;
  genre: Genre;
  format: StoryFormat;
  episode_count?: number;
  target_duration_seconds?: number;
  language: StoryLanguage;
}) {
  return apiFetch<BackendPromptEnhanceResponse>("/stories/prompt/enhance", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createStory(payload: {
  title?: string;
  seed_keyword?: string;
  user_prompt?: string;
  enhanced_prompt?: string;
  genre: Genre;
  format: StoryFormat;
  episode_count: number;
  duration_preset?: string;
  target_duration_seconds?: number;
  language: StoryLanguage;
}) {
  return apiFetch<BackendStory>("/stories", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listStories(page = 1, pageSize = 50) {
  return apiFetch<PaginatedResponse<BackendStorySummary>>(
    `/stories?page=${page}&page_size=${pageSize}`,
  );
}

export function getStory(storyId: string) {
  return apiFetch<BackendStory>(`/stories/${storyId}`);
}

export function deleteStory(storyId: string) {
  return apiFetch<void>(`/stories/${storyId}`, { method: "DELETE" });
}

export function generateOutline(storyId: string, instructions?: string) {
  return apiFetch<BackendOutlineResponse>(`/stories/${storyId}/outline/generate`, {
    method: "POST",
    body: JSON.stringify(instructions ? { instructions } : {}),
  });
}

export function updateOutlineApi(
  storyId: string,
  payload: {
    synopsis?: string;
    main_plots?: string[];
    sub_plots?: string[];
    character_arcs?: { name: string; arc: string }[];
  },
) {
  return apiFetch<BackendOutlineResponse>(`/stories/${storyId}/outline`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function approveOutlineApi(storyId: string, approved = true) {
  return apiFetch<BackendOutlineResponse>(`/stories/${storyId}/outline/approve`, {
    method: "POST",
    body: JSON.stringify({ approved }),
  });
}

export function listEpisodesApi(storyId: string) {
  return apiFetch<BackendEpisode[]>(`/stories/${storyId}/episodes`);
}

export function generateEpisodeDraftApi(
  storyId: string,
  episodeNumber: number,
  options?: { instructions?: string; include_follow_cta_suggestion?: boolean },
) {
  return apiFetch<BackendEpisodeGenerationResponse>(
    `/stories/${storyId}/episodes/${episodeNumber}/generate`,
    {
      method: "POST",
      body: JSON.stringify({
        instructions: options?.instructions,
        include_follow_cta_suggestion: options?.include_follow_cta_suggestion ?? false,
      }),
    },
  );
}

export interface EpisodeStreamStartedEvent {
  job_id: string;
  story_id: string;
  episode_id: string;
  episode_number: number;
  target_duration_seconds: number;
  planned_scene_count: number;
  target_dialogue_words: number;
}

export interface EpisodeStreamStatusEvent {
  phase: string;
  message: string;
  scene_number?: number;
  total_scenes?: number;
}

export interface EpisodeStreamBeat {
  scene_number: number;
  title: string;
  slugline: string;
  target_duration_seconds: number;
  beat_summary: string;
}

export interface EpisodeStreamPlanEvent {
  episode_title: string;
  total_scenes: number;
  target_duration_seconds: number;
  beats: EpisodeStreamBeat[];
}

export interface EpisodeStreamSceneEvent {
  scene: BackendScriptScene;
  scene_number: number;
  total_scenes: number;
  scene_duration_seconds: number;
  scene_dialogue_words: number;
  scene_total_words: number;
  accumulated_duration_seconds: number;
  target_duration_seconds: number;
  accumulated_words: number;
  accumulated_dialogue_words: number;
}

export interface EpisodeStreamCompleteEvent {
  job_id: string;
  episode: BackendEpisode;
  total_scenes: number;
  actual_duration_seconds: number;
  target_duration_seconds: number;
  total_words: number;
  dialogue_words: number;
  continuity_issues: string[];
}

export interface EpisodeStreamErrorEvent {
  code: string;
  message: string;
}

export interface EpisodeStreamHandlers {
  onStarted?: (event: EpisodeStreamStartedEvent) => void;
  onStatus?: (event: EpisodeStreamStatusEvent) => void;
  onPlan?: (event: EpisodeStreamPlanEvent) => void;
  onScene?: (event: EpisodeStreamSceneEvent) => void;
  onComplete?: (event: EpisodeStreamCompleteEvent) => void;
  onError?: (event: EpisodeStreamErrorEvent) => void;
}

export async function streamEpisodeDraftApi(
  storyId: string,
  episodeNumber: number,
  options: { instructions?: string; include_follow_cta_suggestion?: boolean },
  handlers: EpisodeStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const url = `${API_V1}/stories/${storyId}/episodes/${episodeNumber}/generate/stream`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        instructions: options.instructions,
        include_follow_cta_suggestion: options.include_follow_cta_suggestion ?? false,
      }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      `Cannot reach StoryVerse backend at ${API_BASE_URL}. Make sure the API server is running.`,
      0,
      "network_error",
      err,
    );
  }

  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const errObj =
      body && typeof body === "object" && "error" in body
        ? (body as { error?: { code?: string; message?: string; details?: unknown } }).error
        : undefined;
    throw new ApiError(
      errObj?.message || `Streaming request failed with status ${response.status}.`,
      response.status,
      errObj?.code || "http_error",
      errObj?.details,
    );
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new ApiError("Browser did not receive a readable SSE stream.", 0, "stream_error");
  }

  const decoder = new TextDecoder();
  let buffer = "";

  const dispatchBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }

    switch (eventName) {
      case "started":
        handlers.onStarted?.(parsed as EpisodeStreamStartedEvent);
        break;
      case "status":
        handlers.onStatus?.(parsed as EpisodeStreamStatusEvent);
        break;
      case "plan":
        handlers.onPlan?.(parsed as EpisodeStreamPlanEvent);
        break;
      case "scene":
        handlers.onScene?.(parsed as EpisodeStreamSceneEvent);
        break;
      case "complete":
        handlers.onComplete?.(parsed as EpisodeStreamCompleteEvent);
        break;
      case "error": {
        const errEvt = parsed as EpisodeStreamErrorEvent;
        handlers.onError?.(errEvt);
        throw new ApiError(errEvt.message || "Episode generation failed.", 502, errEvt.code);
      }
      default:
        break;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      const block = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      if (block.trim()) {
        dispatchBlock(block);
      }
      separatorIndex = buffer.indexOf("\n\n");
    }
  }

  if (buffer.trim()) {
    dispatchBlock(buffer);
  }
}

export function formatMmSs(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function mapBackendSceneToFrontend(
  episodeId: string,
  sc: BackendScriptScene,
  fallbackIndex: number,
): ScriptScene {
  const num = sc.scene_number || fallbackIndex + 1;
  return {
    id: `${episodeId}-sc-${num}`,
    number: num,
    title: sc.title || `Scene ${String(num).padStart(2, "0")}`,
    slugline: sc.slugline,
    durationEst: formatDurationSeconds(sc.estimated_duration_seconds || 60),
    actionOpening: sc.action_opening,
    dialogue: (sc.dialogue ?? []).map((dl, dIdx) => ({
      id: `${episodeId}-sc-${num}-dl-${dIdx + 1}`,
      speaker: dl.speaker,
      line: dl.line,
    })),
    actionClosing: sc.action_closing,
  };
}

export function generateAllEpisodesApi(
  storyId: string,
  options?: {
    instructions?: string;
    include_follow_cta_suggestion?: boolean;
    overwrite?: boolean;
  },
) {
  return apiFetch<BackendEpisodeGenerationResponse[]>(
    `/stories/${storyId}/episodes/generate`,
    {
      method: "POST",
      body: JSON.stringify({
        instructions: options?.instructions,
        include_follow_cta_suggestion: options?.include_follow_cta_suggestion ?? false,
        overwrite: options?.overwrite ?? false,
      }),
    },
  );
}

export function updateEpisodeApi(
  storyId: string,
  episodeNumber: number,
  payload: {
    title?: string;
    script_scenes?: BackendScriptScene[];
    follow_cta?: string | null;
  },
) {
  return apiFetch<BackendEpisode>(
    `/stories/${storyId}/episodes/${episodeNumber}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function validateEpisodeContinuityApi(storyId: string, episodeNumber: number) {
  return apiFetch<BackendContinuityValidateResponse>(
    `/stories/${storyId}/episodes/${episodeNumber}/continuity/validate`,
    { method: "POST" },
  );
}

export function approveEpisodeApi(
  storyId: string,
  episodeNumber: number,
  approved = true,
) {
  return apiFetch<BackendEpisode>(
    `/stories/${storyId}/episodes/${episodeNumber}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ approved }),
    },
  );
}

// ---------------------------------------------------------------------------
// Conversion helpers between backend DTOs and frontend UI types
// ---------------------------------------------------------------------------

const BACKEND_GENRE_TO_UI: Record<string, Genre> = {
  fantasy: "Fantasy",
  scifi: "Sci-Fi",
  informational: "Informational",
  educational: "Educational",
  promotional: "Promotional",
  action: "Action",
  adventure: "Adventure",
  romance: "Romance",
  comedy: "Comedy",
  romcom: "RomCom",
  horror: "Horror",
  mystery: "Mystery",
  thriller: "Thriller",
  drama: "Drama",
  historical: "Historical",
};

export function parseCustomDurationSeconds(
  duration: EpisodeDuration,
  customDuration?: string,
): number | undefined {
  if (duration !== "Custom") return undefined;
  const raw = (customDuration || "").trim().toLowerCase();
  const numMatch = raw.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return 180;
  const value = Number.parseFloat(numMatch[1]);
  if (!Number.isFinite(value) || value <= 0) return 180;
  if (raw.includes("sec")) return Math.max(10, Math.round(value));
  return Math.max(10, Math.round(value * 60));
}

export function formatDurationPreset(preset: string | null): EpisodeDuration {
  if (!preset) return "3-5 min";
  const key = preset.toLowerCase();
  if (key.startsWith("1-3")) return "1-3 min";
  if (key.startsWith("3-5")) return "3-5 min";
  if (key.startsWith("5-10")) return "5-10 min";
  if (key.startsWith("10-12")) return "10-12 min";
  return "Custom";
}

function formatDurationSeconds(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} EST.`;
}

function mapStoryStage(status: string): {
  stageLabel: string;
  progress: number;
  progressColor: "purple" | "blue" | "violet";
} {
  switch (status) {
    case "draft":
      return { stageLabel: "DRAFT", progress: 15, progressColor: "purple" };
    case "outline_pending_approval":
      return { stageLabel: "OUTLINE REVIEW", progress: 30, progressColor: "purple" };
    case "outline_approved":
      return { stageLabel: "OUTLINE APPROVED", progress: 45, progressColor: "violet" };
    case "script_pending_approval":
      return { stageLabel: "SCRIPT IN REVIEW", progress: 60, progressColor: "purple" };
    case "script_approved":
      return { stageLabel: "SCRIPT APPROVED", progress: 78, progressColor: "blue" };
    case "in_production":
      return { stageLabel: "IN PRODUCTION", progress: 88, progressColor: "blue" };
    case "completed":
      return { stageLabel: "COMPLETED", progress: 100, progressColor: "blue" };
    default:
      return { stageLabel: status.toUpperCase(), progress: 25, progressColor: "purple" };
  }
}

export function mapBackendEpisodeToFrontend(ep: BackendEpisode): EpisodeScript {
  const scenes: ScriptScene[] = (ep.script_scenes ?? []).map((sc, sIdx) =>
    mapBackendSceneToFrontend(ep.id, sc, sIdx),
  );
  const computedEst =
    ep.estimated_duration_seconds ??
    (ep.script_scenes ?? []).reduce((sum, sc) => sum + (sc.estimated_duration_seconds || 0), 0);

  return {
    id: ep.id,
    number: ep.episode_number,
    title: ep.title || `Episode ${String(ep.episode_number).padStart(2, "0")}`,
    status: ep.status === "script_approved" ? "approved" : "draft",
    backendStatus: ep.status,
    generated: scenes.length > 0,
    targetDurationSeconds: ep.target_duration_seconds,
    estimatedDurationSeconds: computedEst,
    dialogueWords: ep.dialogue_words ?? 0,
    totalWords: ep.total_words ?? 0,
    scenes,
    followCtaEnabled: Boolean(ep.follow_cta && ep.follow_cta.trim()),
    followCtaText: ep.follow_cta ?? "",
    continuityPassed: ep.continuity_valid ?? true,
    continuityNote:
      ep.continuity_notes ??
      (scenes.length === 0
        ? "Generate this episode draft to populate scenes and continuity."
        : ep.episode_number === 1
          ? "Opening episode baseline."
          : "Run continuity check after editing."),
  };
}

export function mapFrontendScenesToBackend(scenes: ScriptScene[]): BackendScriptScene[] {
  return scenes.map((sc, idx) => {
    const match = sc.durationEst.match(/(\d+):(\d+)/);
    const estSeconds = match
      ? Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
      : 60;
    return {
      scene_number: sc.number || idx + 1,
      title: sc.title || `Scene ${String(idx + 1).padStart(2, "0")}`,
      slugline: sc.slugline || "INT. SCENE — DAY",
      estimated_duration_seconds: Math.max(5, Math.min(1800, estSeconds || 60)),
      action_opening: sc.actionOpening || "Action beat.",
      dialogue: sc.dialogue.map((d) => ({
        speaker: d.speaker || "SPEAKER",
        line: d.line || "...",
      })),
      action_closing: sc.actionClosing || "Closing beat.",
    };
  });
}

function buildDefaultFrames(storyId: string, genre: Genre, prompt: string): StoryboardFrame[] {
  return [
    {
      id: `${storyId}-fr-1`,
      number: 1,
      title: "01 · OPENING WORLD",
      shotType: "Wide establishing shot",
      prompt: `Atmospheric ${genre.toLowerCase()} establishing frame inspired by: ${prompt}`,
      icon: "clapper",
      generated: false,
      seedHue: 258,
    },
    {
      id: `${storyId}-fr-2`,
      number: 2,
      title: "02 · INCITING SIGN",
      shotType: "Overhead reveal",
      prompt: "Slow overhead shot revealing the central clue.",
      icon: "moon",
      generated: false,
      seedHue: 235,
    },
    {
      id: `${storyId}-fr-3`,
      number: 3,
      title: "03 · DISCOVERY",
      shotType: "Medium character shot",
      prompt: "Protagonist reacts to the turning point under dramatic rim lighting.",
      icon: "compass",
      generated: false,
      seedHue: 272,
    },
    {
      id: `${storyId}-fr-4`,
      number: 4,
      title: "04 · RISING TENSION",
      shotType: "Close-up detail",
      prompt: "Close-up highlighting the emotional anchor of the scene.",
      icon: "flame",
      generated: false,
      seedHue: 28,
    },
    {
      id: `${storyId}-fr-5`,
      number: 5,
      title: "05 · THE CHOICE",
      shotType: "Two-shot dialogue",
      prompt: "Balanced two-shot dialogue frame with crisp depth separation.",
      icon: "voice",
      generated: false,
      seedHue: 215,
    },
    {
      id: `${storyId}-fr-6`,
      number: 6,
      title: "06 · CLIFFHANGER",
      shotType: "Dynamic action frame",
      prompt: "Energetic closing frame propelling viewers into the next episode.",
      icon: "door",
      generated: false,
      seedHue: 290,
    },
  ];
}

export function mapBackendStoryToProject(
  story: BackendStory,
  episodes: BackendEpisode[],
): StoryProject {
  const genre = BACKEND_GENRE_TO_UI[story.genre.toLowerCase()] ?? "Fantasy";
  const prompt = story.enhanced_prompt || story.user_prompt || story.seed_keyword || "";
  const stage = mapStoryStage(story.status);
  const language = (
    ["English", "Hindi", "Gujarati"].includes(story.language) ? story.language : "English"
  ) as StoryLanguage;
  const duration = formatDurationPreset(story.duration_preset);

  const mappedEpisodes: EpisodeScript[] =
    episodes.length > 0
      ? episodes.map(mapBackendEpisodeToFrontend)
      : Array.from({ length: story.episode_count }, (_, idx) => ({
          id: `${story.id}-placeholder-ep-${idx + 1}`,
          number: idx + 1,
          title:
            story.episode_plans?.find((p) => p.episode_number === idx + 1)?.title ||
            `Episode ${String(idx + 1).padStart(2, "0")}`,
          status: "draft" as const,
          backendStatus: "draft",
          generated: false,
          scenes: [],
          followCtaEnabled: false,
          followCtaText: "",
          continuityPassed: true,
          continuityNote: "Generate this episode draft to populate scenes and continuity.",
        }));

  return {
    id: story.id,
    backendId: story.id,
    backendStatus: story.status,
    targetDurationSeconds: story.target_duration_seconds,
    title: story.title,
    tagline: prompt.length > 68 ? `${prompt.slice(0, 65)}...` : prompt,
    prompt,
    genre,
    format: story.format,
    episodeCount: story.episode_count,
    duration,
    customDuration:
      duration === "Custom" ? `${Math.round(story.target_duration_seconds / 60)} min` : undefined,
    language,
    stageLabel: stage.stageLabel,
    progress: stage.progress,
    progressColor: stage.progressColor,
    createdAt: story.created_at.slice(0, 10),
    updatedAt: story.updated_at.slice(0, 10),
    outline: {
      synopsis: story.synopsis ?? "",
      mainPlot: (story.main_plots ?? []).join("\n\n"),
      subPlots: story.sub_plots ?? [],
      characterArcs: story.character_arcs ?? [],
      approved: Boolean(story.outline_approved_at),
    },
    episodes: mappedEpisodes,
    production: {
      aspectRatio: "16:9" as AspectRatio,
      visualStyle: "3D animation" as VisualStyle,
      characterMode: "ai-generated",
      selectedCharacterIds: [],
      generateDialogueAudio: true,
      enableLipSync: true,
      preserveSceneContinuity: true,
      storyboardStatus: "draft",
      videoStatus: "idle",
      frames: buildDefaultFrames(story.id, genre, prompt),
      videoDuration: duration === "1-3 min" ? "02:00" : "04:00",
      videoResolution: "1080p",
    },
  };
}

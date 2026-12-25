import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  INITIAL_CHANNELS,
  INITIAL_CHARACTERS,
  INITIAL_PROJECTS,
  INITIAL_SCHEDULE,
  type AspectRatio,
  type EpisodeDuration,
  type EpisodeScript,
  type Genre,
  type PublishMode,
  type ReleaseSchedule,
  type ScriptScene,
  type SocialChannel,
  type StoryCharacter,
  type StoryFormat,
  type StoryLanguage,
  type StoryProject,
  type StoryboardFrame,
  type VisualStyle,
  type WeekDay,
} from "~/data/seed";
import {
  deleteStory as deleteStoryApi,
  getStory,
  listEpisodesApi,
  listStories,
  mapBackendStoryToProject,
} from "~/utils/api";

const STORAGE_KEY = "storyverse.workspace.v1";

interface PersistedState {
  projects: StoryProject[];
  activeProjectId: string;
  characters: StoryCharacter[];
  channels: SocialChannel[];
  schedule: ReleaseSchedule;
}

export interface CreateStoryInput {
  title?: string;
  prompt: string;
  genre: Genre;
  format: StoryFormat;
  episodeCount: number;
  duration: EpisodeDuration;
  customDuration?: string;
  language: StoryLanguage;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: "info" | "success";
}

interface StoryVerseContextValue {
  projects: StoryProject[];
  activeProject: StoryProject;
  characters: StoryCharacter[];
  channels: SocialChannel[];
  schedule: ReleaseSchedule;
  toast: ToastMessage | null;
  dismissToast: () => void;
  notify: (text: string, tone?: "info" | "success") => void;
  backendConnected: boolean | null;
  syncFromBackend: () => Promise<void>;
  upsertProject: (project: StoryProject, makeActive?: boolean) => void;
  refreshBackendProject: (backendId: string) => Promise<StoryProject | null>;
  setActiveProjectId: (id: string) => void;
  createOrUpdateStory: (input: CreateStoryInput) => StoryProject;
  deleteProject: (id: string) => void;
  updateOutline: (
    projectId: string,
    patch: Partial<StoryProject["outline"]>,
  ) => void;
  updateEpisode: (
    projectId: string,
    episodeId: string,
    updater: (episode: EpisodeScript) => EpisodeScript,
  ) => void;
  addSceneToEpisode: (projectId: string, episodeId: string) => ScriptScene;
  upsertCharacter: (character: StoryCharacter) => void;
  deleteCharacter: (id: string) => void;
  updateProduction: (
    projectId: string,
    patch: Partial<StoryProject["production"]>,
  ) => void;
  updateStoryboardFrame: (
    projectId: string,
    frameId: string,
    patch: Partial<StoryboardFrame>,
  ) => void;
  generateAllStoryboardFrames: (projectId: string) => void;
  toggleChannelConnection: (
    channelId: SocialChannel["id"],
    handle?: string,
  ) => void;
  updateSchedule: (patch: Partial<ReleaseSchedule>) => void;
  publishEpisodes: (mode: PublishMode, episodeNumbers: number[]) => void;
  draftDraftIdea?: {
    prompt?: string;
    genre?: Genre;
    format?: StoryFormat;
    episodeCount?: number;
    duration?: EpisodeDuration;
  };
  setTemplatePrefill: (prefill: {
    prompt: string;
    genre: Genre;
    format: StoryFormat;
    episodeCount: number;
    duration: EpisodeDuration;
  }) => void;
  clearTemplatePrefill: () => void;
  metrics: {
    activeProjects: number;
    scriptsDrafted: number;
    charactersSaved: number;
    videosExported: number;
  };
}

const StoryVerseContext = createContext<StoryVerseContextValue | null>(null);

function deriveTitleFromPrompt(prompt: string, genre: Genre): string {
  const cleaned = prompt.replace(/[.!?]+/g, "").trim();
  if (!cleaned) return `Untitled ${genre} Story`;
  const words = cleaned.split(/\s+/).filter(Boolean);
  const pick = words.slice(0, Math.min(4, words.length)).join(" ");
  return pick.charAt(0).toUpperCase() + pick.slice(1);
}

function buildScaffoldProject(input: CreateStoryInput): StoryProject {
  const id = `story-${Date.now()}`;
  const title = input.title?.trim() || deriveTitleFromPrompt(input.prompt, input.genre);
  const count = input.format === "single" ? 1 : Math.max(1, input.episodeCount);
  const episodeTitles = [
    "The first spark",
    "Crossing the threshold",
    "Hidden motives",
    "The turning point",
    "Fractured trust",
    "Into the storm",
    "The cost of truth",
    "Echoes of yesterday",
    "Point of no return",
    "Final horizon",
  ];

  const episodes: EpisodeScript[] = Array.from({ length: count }, (_, idx) => {
    const epNum = idx + 1;
    const epTitle = episodeTitles[idx % episodeTitles.length];
    return {
      id: `${id}-ep-${epNum}`,
      number: epNum,
      title: epTitle,
      status: "draft",
      followCtaEnabled: false,
      followCtaText:
        epNum < count
          ? `Follow for Episode ${String(epNum + 1).padStart(2, "0")} next week!`
          : "Follow Story Verse for our next original series!",
      continuityPassed: true,
      continuityNote:
        epNum === 1
          ? "Opening episode initialized cleanly from your story brief."
          : `Resumes directly from the final beat of Episode ${String(epNum - 1).padStart(2, "0")}.`,
      scenes: [
        {
          id: `${id}-ep-${epNum}-sc-1`,
          number: 1,
          title: epNum === 1 ? "Opening spark" : "Continuing momentum",
          slugline:
            epNum === 1
              ? "EXT. OPENING LOCATION — NIGHT"
              : "INT. NEXT CHAPTER — CONTINUOUS",
          durationEst:
            input.duration === "1-3 min" ? "01:10 EST." : "01:45 EST.",
          actionOpening:
            epNum === 1
              ? `${input.prompt.trim()}`
              : `Moments after Episode ${String(epNum - 1).padStart(2, "0")}, the stakes intensify as new clues surface.`,
          dialogue: [
            {
              id: `${id}-dl-${epNum}-1`,
              speaker: "PROTAGONIST",
              line:
                epNum === 1
                  ? "This changes everything we thought we knew."
                  : "We only get one chance before dawn.",
            },
            {
              id: `${id}-dl-${epNum}-2`,
              speaker: "ALLY",
              line: "Then stay close—and don't look back.",
            },
          ],
          actionClosing:
            "A sharp reveal shifts the direction of the scene as the camera slowly pushes in.",
        },
      ],
    };
  });

  const frames: StoryboardFrame[] = [
    {
      id: `${id}-fr-1`,
      number: 1,
      title: "01 · OPENING WORLD",
      shotType: "Wide establishing shot",
      prompt: `Atmospheric ${input.genre.toLowerCase()} establishing frame inspired by: ${input.prompt}`,
      icon: "clapper",
      generated: false,
      seedHue: 258,
    },
    {
      id: `${id}-fr-2`,
      number: 2,
      title: "02 · INCITING SIGN",
      shotType: "Overhead reveal",
      prompt: "Slow overhead shot revealing the central clue of the story.",
      icon: "moon",
      generated: false,
      seedHue: 235,
    },
    {
      id: `${id}-fr-3`,
      number: 3,
      title: "03 · DISCOVERY",
      shotType: "Medium character shot",
      prompt: "Protagonist reacts to the turning point under dramatic rim lighting.",
      icon: "compass",
      generated: false,
      seedHue: 272,
    },
    {
      id: `${id}-fr-4`,
      number: 4,
      title: "04 · RISING TENSION",
      shotType: "Close-up detail",
      prompt: "Intimate close-up highlighting the emotional anchor of the scene.",
      icon: "flame",
      generated: false,
      seedHue: 28,
    },
    {
      id: `${id}-fr-5`,
      number: 5,
      title: "05 · THE CHOICE",
      shotType: "Two-shot dialogue",
      prompt: "Balanced two-shot dialogue frame with crisp depth separation.",
      icon: "voice",
      generated: false,
      seedHue: 215,
    },
    {
      id: `${id}-fr-6`,
      number: 6,
      title: "06 · CLIFFHANGER",
      shotType: "Dynamic action frame",
      prompt: "Energetic closing frame propelling viewers into the next episode.",
      icon: "door",
      generated: false,
      seedHue: 290,
    },
  ];

  const today = new Date().toISOString().slice(0, 10);
  return {
    id,
    title,
    tagline:
      input.prompt.trim().length > 68
        ? `${input.prompt.trim().slice(0, 65)}...`
        : input.prompt.trim(),
    prompt: input.prompt.trim(),
    genre: input.genre,
    format: input.format,
    episodeCount: count,
    duration: input.duration,
    customDuration: input.customDuration,
    language: input.language,
    stageLabel: "SCRIPT IN REVIEW",
    progress: 35,
    progressColor: "purple",
    createdAt: today,
    updatedAt: today,
    outline: {
      synopsis: `${input.prompt.trim()} Written in ${input.language} as a ${
        input.format === "single" ? "single complete story" : `${count}-episode series`
      } (${input.duration === "Custom" ? input.customDuration || "custom length" : input.duration}) in the ${input.genre} genre.`,
      mainPlot: `A high-stakes ${input.genre.toLowerCase()} journey centered on resolving the core conflict introduced in Episode 01.`,
      subPlots: [
        "An unexpected ally tests whether the protagonist can share the burden.",
        "A hidden detail from the opening scene returns with a surprising consequence.",
      ],
      characterArcs: [
        {
          name: "Protagonist",
          arc: "Evolves from reacting to mystery toward actively shaping the outcome.",
        },
        {
          name: "Ally",
          arc: "Chooses loyalty over secrecy when the stakes peak.",
        },
      ],
      approved: false,
    },
    episodes,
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
      frames,
      videoDuration: input.duration === "1-3 min" ? "02:18" : "04:32",
      videoResolution: "1080p",
    },
  };
}

export function StoryVerseProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<StoryProject[]>(INITIAL_PROJECTS);
  const [activeProjectId, setActiveProjectIdState] = useState<string>(
    INITIAL_PROJECTS[0].id,
  );
  const [characters, setCharacters] =
    useState<StoryCharacter[]>(INITIAL_CHARACTERS);
  const [channels, setChannels] = useState<SocialChannel[]>(INITIAL_CHANNELS);
  const [schedule, setSchedule] = useState<ReleaseSchedule>(INITIAL_SCHEDULE);
  const [hydrated, setHydrated] = useState(false);
  const [backendConnected, setBackendConnected] = useState<boolean | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [templatePrefill, setTemplatePrefillState] = useState<{
    prompt: string;
    genre: Genre;
    format: StoryFormat;
    episodeCount: number;
    duration: EpisodeDuration;
  } | undefined>(undefined);

  // Hydrate persisted state safely on client only to keep SSR deterministic.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
          setProjects(parsed.projects);
        }
        if (parsed.activeProjectId) {
          setActiveProjectIdState(parsed.activeProjectId);
        }
        if (Array.isArray(parsed.characters)) {
          setCharacters(parsed.characters);
        }
        if (Array.isArray(parsed.channels)) {
          setChannels(parsed.channels);
        }
        if (parsed.schedule) {
          setSchedule(parsed.schedule);
        }
      }
    } catch {
      // Ignore corrupt storage entries.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: PersistedState = {
        projects,
        activeProjectId,
        characters,
        channels,
        schedule,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors.
    }
  }, [hydrated, projects, activeProjectId, characters, channels, schedule]);

  const notify = useCallback((text: string, tone: "info" | "success" = "success") => {
    const id = String(Date.now());
    setToast({ id, text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const dismissToast = useCallback(() => setToast(null), []);

  const upsertProject = useCallback((project: StoryProject, makeActive = false) => {
    setProjects((prev) => {
      const idx = prev.findIndex(
        (p) => p.id === project.id || (project.backendId && p.backendId === project.backendId),
      );
      if (idx === -1) {
        return [project, ...prev];
      }
      const next = [...prev];
      next[idx] = project;
      return next;
    });
    if (makeActive) {
      setActiveProjectIdState(project.id);
    }
  }, []);

  const refreshBackendProject = useCallback(
    async (backendId: string): Promise<StoryProject | null> => {
      try {
        const [story, episodes] = await Promise.all([
          getStory(backendId),
          listEpisodesApi(backendId),
        ]);
        const mapped = mapBackendStoryToProject(story, episodes);
        upsertProject(mapped, false);
        setBackendConnected(true);
        return mapped;
      } catch {
        return null;
      }
    },
    [upsertProject],
  );

  const syncFromBackend = useCallback(async () => {
    try {
      const list = await listStories(1, 50);
      setBackendConnected(true);
      const hydratedBackend = await Promise.all(
        list.items.map(async (summary) => {
          const [story, episodes] = await Promise.all([
            getStory(summary.id),
            listEpisodesApi(summary.id),
          ]);
          return mapBackendStoryToProject(story, episodes);
        }),
      );
      if (hydratedBackend.length === 0) return;
      setProjects((prev) => {
        const backendIds = new Set(hydratedBackend.map((p) => p.backendId));
        const localOnly = prev.filter((p) => !p.backendId && !backendIds.has(p.id));
        return [...hydratedBackend, ...localOnly];
      });
    } catch {
      setBackendConnected(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void syncFromBackend();
  }, [hydrated, syncFromBackend]);

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === activeProjectId) ?? projects[0];
  }, [projects, activeProjectId]);

  const setActiveProjectId = useCallback((id: string) => {
    setActiveProjectIdState(id);
  }, []);

  const createOrUpdateStory = useCallback(
    (input: CreateStoryInput) => {
      const created = buildScaffoldProject(input);
      setProjects((prev) => [created, ...prev]);
      setActiveProjectIdState(created.id);
      setTemplatePrefillState(undefined);
      notify(`Created "${created.title}" — moving into Script Studio`);
      return created;
    },
    [notify],
  );

  const deleteProject = useCallback(
    (id: string) => {
      const target = projects.find((p) => p.id === id);
      if (target?.backendId) {
        void deleteStoryApi(target.backendId)
          .then(() => {
            setProjects((prev) => {
              const next = prev.filter((p) => p.id !== id);
              if (next.length === 0) return INITIAL_PROJECTS;
              if (activeProjectId === id && next[0]) {
                setActiveProjectIdState(next[0].id);
              }
              return next;
            });
            notify("Project removed", "info");
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : "Failed to delete project.";
            notify(msg, "info");
          });
        return;
      }
      setProjects((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((p) => p.id !== id);
        if (activeProjectId === id && next[0]) {
          setActiveProjectIdState(next[0].id);
        }
        return next;
      });
      notify("Project removed", "info");
    },
    [activeProjectId, notify, projects],
  );

  const updateOutline = useCallback(
    (projectId: string, patch: Partial<StoryProject["outline"]>) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                outline: { ...p.outline, ...patch },
                updatedAt: new Date().toISOString().slice(0, 10),
              }
            : p,
        ),
      );
    },
    [],
  );

  const updateEpisode = useCallback(
    (
      projectId: string,
      episodeId: string,
      updater: (episode: EpisodeScript) => EpisodeScript,
    ) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const episodes = p.episodes.map((ep) =>
            ep.id === episodeId ? updater(ep) : ep,
          );
          const approvedCount = episodes.filter((e) => e.status === "approved").length;
          const progress = Math.max(
            p.progress,
            Math.min(100, Math.round(45 + (approvedCount / Math.max(1, episodes.length)) * 35)),
          );
          return {
            ...p,
            episodes,
            progress,
            stageLabel:
              approvedCount === episodes.length ? "STORYBOARD" : p.stageLabel,
            updatedAt: new Date().toISOString().slice(0, 10),
          };
        }),
      );
    },
    [],
  );

  const addSceneToEpisode = useCallback(
    (projectId: string, episodeId: string) => {
      let createdScene: ScriptScene = {
        id: `sc-${Date.now()}`,
        number: 1,
        title: "New scene",
        slugline: "INT. NEW LOCATION — NIGHT",
        durationEst: "01:20 EST.",
        actionOpening:
          "Describe the atmosphere, visual action, and character movement as the scene opens.",
        dialogue: [
          {
            id: `dl-${Date.now()}`,
            speaker: "MIRA",
            line: "We can't stop here. Not now.",
          },
        ],
        actionClosing:
          "The scene turns on an unexpected beat leading into the next cut.",
      };
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            episodes: p.episodes.map((ep) => {
              if (ep.id !== episodeId) return ep;
              const nextNum = ep.scenes.length + 1;
              createdScene = {
                ...createdScene,
                number: nextNum,
                title: `Scene ${String(nextNum).padStart(2, "0")}`,
              };
              return { ...ep, scenes: [...ep.scenes, createdScene] };
            }),
          };
        }),
      );
      notify("Added a new scene to the episode");
      return createdScene;
    },
    [notify],
  );

  const upsertCharacter = useCallback(
    (character: StoryCharacter) => {
      setCharacters((prev) => {
        const exists = prev.some((c) => c.id === character.id);
        if (exists) {
          return prev.map((c) => (c.id === character.id ? character : c));
        }
        return [character, ...prev];
      });
      notify(`Saved character "${character.name}"`);
    },
    [notify],
  );

  const deleteCharacter = useCallback(
    (id: string) => {
      setCharacters((prev) => prev.filter((c) => c.id !== id));
      notify("Character removed from vault", "info");
    },
    [notify],
  );

  const updateProduction = useCallback(
    (projectId: string, patch: Partial<StoryProject["production"]>) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                production: { ...p.production, ...patch },
                updatedAt: new Date().toISOString().slice(0, 10),
              }
            : p,
        ),
      );
    },
    [],
  );

  const updateStoryboardFrame = useCallback(
    (
      projectId: string,
      frameId: string,
      patch: Partial<StoryboardFrame>,
    ) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            production: {
              ...p.production,
              frames: p.production.frames.map((fr) =>
                fr.id === frameId ? { ...fr, ...patch } : fr,
              ),
            },
          };
        }),
      );
    },
    [],
  );

  const generateAllStoryboardFrames = useCallback(
    (projectId: string) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            stageLabel: "STORYBOARD",
            progress: Math.max(p.progress, 78),
            production: {
              ...p.production,
              storyboardStatus: "ready",
              frames: p.production.frames.map((fr) => ({
                ...fr,
                generated: true,
              })),
            },
          };
        }),
      );
      notify("Generated 06 storyboard frames for review");
    },
    [notify],
  );

  const toggleChannelConnection = useCallback(
    (channelId: SocialChannel["id"], handle?: string) => {
      setChannels((prev) =>
        prev.map((ch) => {
          if (ch.id !== channelId) return ch;
          const nextConnected = handle !== undefined ? true : !ch.connected;
          return {
            ...ch,
            connected: nextConnected,
            handle:
              handle !== undefined
                ? handle
                : ch.handle || `@storyverse.${channelId}`,
          };
        }),
      );
    },
    [],
  );

  const updateSchedule = useCallback(
    (patch: Partial<ReleaseSchedule>) => {
      setSchedule((prev) => ({
        ...prev,
        ...patch,
        day: (patch.day as WeekDay) ?? prev.day,
      }));
    },
    [],
  );

  const publishEpisodes = useCallback(
    (mode: PublishMode, episodeNumbers: number[]) => {
      setSchedule((prev) => ({
        ...prev,
        mode,
        publishedEpisodes: Array.from(
          new Set([...prev.publishedEpisodes, ...episodeNumbers]),
        ).sort((a, b) => a - b),
      }));
      if (mode === "schedule") {
        notify(
          `Scheduled ${episodeNumbers.length} episode(s) weekly starting ${schedule.day} at ${schedule.time} ${schedule.timezone}`,
        );
      } else if (mode === "full-series") {
        notify(`Published full series (${episodeNumbers.length} episodes)`);
      } else {
        notify(`Episode ${String(episodeNumbers[0] ?? 1).padStart(2, "0")} published live!`);
      }
    },
    [notify, schedule.day, schedule.time, schedule.timezone],
  );

  const metrics = useMemo(() => {
    const seededBaseScripts = projects.reduce(
      (sum, p) => sum + p.episodes.length,
      0,
    );
    const scriptsDrafted = Math.max(12, seededBaseScripts + 5);
    const videosExported =
      projects.filter((p) => p.production.videoStatus === "ready").length + 1;
    return {
      activeProjects: projects.length,
      scriptsDrafted,
      charactersSaved: characters.length,
      videosExported,
    };
  }, [projects, characters]);

  const value: StoryVerseContextValue = {
    projects,
    activeProject,
    characters,
    channels,
    schedule,
    toast,
    dismissToast,
    notify,
    backendConnected,
    syncFromBackend,
    upsertProject,
    refreshBackendProject,
    setActiveProjectId,
    createOrUpdateStory,
    deleteProject,
    updateOutline,
    updateEpisode,
    addSceneToEpisode,
    upsertCharacter,
    deleteCharacter,
    updateProduction,
    updateStoryboardFrame,
    generateAllStoryboardFrames,
    toggleChannelConnection,
    updateSchedule,
    publishEpisodes,
    draftDraftIdea: templatePrefill,
    setTemplatePrefill: setTemplatePrefillState,
    clearTemplatePrefill: () => setTemplatePrefillState(undefined),
    metrics,
  };

  return (
    <StoryVerseContext.Provider value={value}>
      {children}
    </StoryVerseContext.Provider>
  );
}

export function useStoryVerse() {
  const ctx = useContext(StoryVerseContext);
  if (!ctx) {
    throw new Error("useStoryVerse must be used inside StoryVerseProvider");
  }
  return ctx;
}

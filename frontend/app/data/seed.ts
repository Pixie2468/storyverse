export const ALL_GENRES = [
  "Fantasy",
  "Sci-Fi",
  "Adventure",
  "Romance",
  "Comedy",
  "Horror",
  "Mystery",
  "Thriller",
  "Drama",
  "Educational",
  "Historical",
  "Promotional",
  "Informational",
  "Action",
  "RomCom",
] as const;

export type Genre = (typeof ALL_GENRES)[number];

export type StoryFormat = "single" | "episodic";

export type StoryLanguage = "English" | "Hindi" | "Gujarati";

export type EpisodeDuration =
  | "1-3 min"
  | "3-5 min"
  | "5-10 min"
  | "10-12 min"
  | "Custom";

export type AspectRatio = "16:9" | "9:16" | "1:1";

export type VisualStyle = "3D animation" | "2D animation" | "Real person";

export type CharacterSource = "ai-generated" | "uploaded" | "ai-avatar";

export type CharacterRole =
  | "PROTAGONIST"
  | "ALLY"
  | "ANTAGONIST"
  | "COMPANION"
  | "SUPPORTING"
  | "AVATAR";

export type PublishMode = "single" | "full-series" | "schedule";

export type WeekDay = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

export interface ScriptDialogueLine {
  id: string;
  speaker: string;
  line: string;
}

export interface ScriptScene {
  id: string;
  number: number;
  title: string;
  slugline: string;
  durationEst: string;
  actionOpening: string;
  dialogue: ScriptDialogueLine[];
  actionClosing: string;
}

export interface EpisodeScript {
  id: string;
  number: number;
  title: string;
  status: "draft" | "approved";
  backendStatus?: string;
  generated?: boolean;
  targetDurationSeconds?: number;
  estimatedDurationSeconds?: number;
  dialogueWords?: number;
  totalWords?: number;
  scenes: ScriptScene[];
  followCtaEnabled: boolean;
  followCtaText: string;
  continuityPassed: boolean;
  continuityNote: string;
}

export interface StoryOutline {
  synopsis: string;
  mainPlot: string;
  subPlots: string[];
  characterArcs: { name: string; arc: string }[];
  approved: boolean;
}

export interface StoryCharacter {
  id: string;
  projectId: string;
  initials: string;
  name: string;
  role: CharacterRole;
  description: string;
  source: CharacterSource;
  avatarColor: string;
  imageUrl?: string;
}

export type FrameIconType =
  | "clapper"
  | "moon"
  | "compass"
  | "flame"
  | "voice"
  | "door";

export interface StoryboardFrame {
  id: string;
  number: number;
  title: string;
  shotType: string;
  prompt: string;
  icon: FrameIconType;
  generated: boolean;
  seedHue: number;
}

export interface ProjectProduction {
  aspectRatio: AspectRatio;
  visualStyle: VisualStyle;
  characterMode: "ai-avatar" | "ai-generated" | "uploaded";
  selectedCharacterIds: string[];
  generateDialogueAudio: boolean;
  enableLipSync: boolean;
  preserveSceneContinuity: boolean;
  storyboardStatus: "draft" | "ready";
  videoStatus: "idle" | "rendering" | "ready";
  frames: StoryboardFrame[];
  videoDuration: string;
  videoResolution: string;
}

export interface StoryProject {
  id: string;
  backendId?: string;
  backendStatus?: string;
  targetDurationSeconds?: number;
  title: string;
  tagline: string;
  prompt: string;
  genre: Genre;
  format: StoryFormat;
  episodeCount: number;
  duration: EpisodeDuration;
  customDuration?: string;
  language: StoryLanguage;
  stageLabel: string;
  progress: number;
  progressColor: "purple" | "blue" | "violet";
  outline: StoryOutline;
  episodes: EpisodeScript[];
  production: ProjectProduction;
  createdAt: string;
  updatedAt: string;
}

export interface SocialChannel {
  id: "youtube" | "instagram" | "facebook";
  code: string;
  name: string;
  connected: boolean;
  handle: string;
  color: string;
}

export interface ReleaseSchedule {
  mode: PublishMode;
  day: WeekDay;
  time: string;
  timezone: string;
  savedAt?: string;
  publishedEpisodes: number[];
}

export interface StoryTemplate {
  id: string;
  title: string;
  genre: Genre;
  format: StoryFormat;
  episodes: number;
  duration: EpisodeDuration;
  description: string;
  prompt: string;
}

export const INITIAL_PROJECTS: StoryProject[] = [
  {
    id: "the-last-ember",
    title: "The Last Ember",
    tagline: "A forgotten flame. A kingdom on the edge.",
    prompt:
      "A young cartographer discovers that the stars are moving to reveal a hidden map...",
    genre: "Fantasy",
    format: "episodic",
    episodeCount: 6,
    duration: "3-5 min",
    language: "English",
    stageLabel: "SCRIPT IN REVIEW",
    progress: 68,
    progressColor: "purple",
    createdAt: "2026-12-10",
    updatedAt: "2026-12-23",
    outline: {
      synopsis:
        "Inside a crumbling cliffside observatory, apprentice cartographer Mira Sol discovers that the constellations are slowly rearranging themselves to trace a forbidden route toward the Last Ember—the dying heart of the kingdom. Joined by quiet archivist Elian Voss, she must decide whether to restore the flame to the Ash King or release its power back to the world.",
      mainPlot:
        "Mira Sol uncovers a living star-map hidden beneath the observatory floor and races to locate the Last Ember before the final eclipse seals the realm in endless winter.",
      subPlots: [
        "Elian Voss secretly guards a torn ledger linking his family to the original extinguishing of the ember.",
        "Pip, a tiny mechanical bird, replays fractured acoustic memories from the last keeper whenever fire draws near.",
        "Nara, a border scout, shifts alliances as rival factions gather at the Hollow Gate.",
      ],
      characterArcs: [
        {
          name: "Mira Sol",
          arc: "Moves from cautious observer tracing safe borders to a decisive leader willing to redraw the fate of her kingdom.",
        },
        {
          name: "Elian Voss",
          arc: "Breaks his silence around ancestral guilt to trust Mira with the truth behind the Observatory Seal.",
        },
        {
          name: "The Ash King",
          arc: "Driven by fear of vanishing, he clings to the dying flame even as it consumes the realm he vowed to protect.",
        },
      ],
      approved: false,
    },
    episodes: [
      {
        id: "ep-1",
        number: 1,
        title: "The map awakens",
        status: "draft",
        followCtaEnabled: false,
        followCtaText:
          "Follow Story Verse to catch Episode 02 next week—and comment which star path Mira should take.",
        continuityPassed: true,
        continuityNote:
          "Episode opens from the last approved story beat. No timeline conflicts detected.",
        scenes: [
          {
            id: "ep-1-sc-1",
            number: 1,
            title: "The old observatory",
            slugline: "EXT. THE OLD OBSERVATORY — NIGHT",
            durationEst: "01:45 EST.",
            actionOpening:
              "A cold wind sweeps across the broken stone. Above, constellations drift out of alignment — one by one, they form the shape of a door.",
            dialogue: [
              {
                id: "dl-1",
                speaker: "MIRA",
                line: "That star wasn't there yesterday.",
              },
              {
                id: "dl-2",
                speaker: "ELIAN",
                line: "Neither was the path beneath it.",
              },
            ],
            actionClosing:
              "A faint ember glows inside the map. Mira reaches for it — the observatory doors slam shut.",
          },
          {
            id: "ep-1-sc-2",
            number: 2,
            title: "The locked brass compass",
            slugline: "INT. OBSERVATORY FLOOR — CONTINUOUS",
            durationEst: "01:30 EST.",
            actionOpening:
              "Dust rains from the dome ribs as Pip flutters onto the bronze pedestal, chirping a metallic chord that echoes across the empty hall.",
            dialogue: [
              {
                id: "dl-3",
                speaker: "MIRA",
                line: "The door didn't close on the wind. It recognized the ink.",
              },
              {
                id: "dl-4",
                speaker: "ELIAN",
                line: "Then we leave the chart behind. Every keeper who chased that light never returned.",
              },
            ],
            actionClosing:
              "Mira presses her palm over the glowing line. A hidden stairwell grinds open beneath the star dial.",
          },
          {
            id: "ep-1-sc-3",
            number: 3,
            title: "First breath of ash",
            slugline: "INT. SUBTERRANEAN PASSAGE — NIGHT",
            durationEst: "01:25 EST.",
            actionOpening:
              "Warm amber light pulses from far below, carrying the faint sound of a distant bell through the spiral stone steps.",
            dialogue: [
              {
                id: "dl-5",
                speaker: "MIRA",
                line: "Stay close, Elian. The map is still drawing itself.",
              },
            ],
            actionClosing:
              "At the foot of the stairs, a sealed iron gate bears the crest of the Ash King — already cracked from within.",
          },
        ],
      },
      {
        id: "ep-2",
        number: 2,
        title: "A stranger at the gate",
        status: "draft",
        followCtaEnabled: false,
        followCtaText:
          "Subscribe for Episode 03 and uncover who really unlocked the Hollow Gate.",
        continuityPassed: true,
        continuityNote:
          "Directly resumes at the cracked iron gate ending from Episode 01.",
        scenes: [
          {
            id: "ep-2-sc-1",
            number: 1,
            title: "Nara's warning",
            slugline: "INT. HOLLOW GATE — NIGHT",
            durationEst: "01:50 EST.",
            actionOpening:
              "Lantern smoke curls around the cracked crest as a hooded scout steps out of the shadows with a drawn flare.",
            dialogue: [
              {
                id: "dl-2-1",
                speaker: "NARA",
                line: "If you came to relight the crown, turn around.",
              },
              {
                id: "dl-2-2",
                speaker: "MIRA",
                line: "We came because the stars moved first.",
              },
            ],
            actionClosing:
              "Nara lowers the flare just enough to reveal the glowing ash mark on her wrist.",
          },
          {
            id: "ep-2-sc-2",
            number: 2,
            title: "Echoes in the ledger",
            slugline: "INT. GATEHOUSE ARCHIVE — NIGHT",
            durationEst: "01:40 EST.",
            actionOpening:
              "Elian unfolds the torn ledger page beside Nara's lantern. The matching seal shimmers between the lines.",
            dialogue: [
              {
                id: "dl-2-3",
                speaker: "ELIAN",
                line: "My grandfather signed the lock order.",
              },
            ],
            actionClosing:
              "Pip suddenly mimics a forgotten voice whispering a single coordinate.",
          },
        ],
      },
      {
        id: "ep-3",
        number: 3,
        title: "The ember's price",
        status: "draft",
        followCtaEnabled: false,
        followCtaText: "Follow to see Episode 04: Into the hollow.",
        continuityPassed: true,
        continuityNote: "Opens with the whispered coordinate from Episode 02.",
        scenes: [
          {
            id: "ep-3-sc-1",
            number: 1,
            title: "The ash bridge",
            slugline: "EXT. ASH BRIDGE — DAWN",
            durationEst: "02:10 EST.",
            actionOpening:
              "Pale ash drifts like snow over a narrow bridge spanning a canyon of cold obsidian vents.",
            dialogue: [
              {
                id: "dl-3-1",
                speaker: "MIRA",
                line: "Every step forward dims one constellation on the parchment.",
              },
            ],
            actionClosing:
              "Far across the chasm, the Oracle's silhouette lifts a single brass lamp.",
          },
        ],
      },
      {
        id: "ep-4",
        number: 4,
        title: "Into the hollow",
        status: "draft",
        followCtaEnabled: false,
        followCtaText: "Follow for the season finale.",
        continuityPassed: true,
        continuityNote: "Connects cleanly to the Oracle's signal on the ridge.",
        scenes: [
          {
            id: "ep-4-sc-1",
            number: 1,
            title: "The Oracle's lantern",
            slugline: "INT. THE HOLLOW SANCTUM — DUSK",
            durationEst: "02:00 EST.",
            actionOpening:
              "Reflective pools mirror a sky that does not match the world above. The Oracle waits beside a ring of silent braziers.",
            dialogue: [
              {
                id: "dl-4-1",
                speaker: "THE ORACLE",
                line: "A map does not only show what is hidden. It asks what you are willing to lose.",
              },
            ],
            actionClosing:
              "The Ash King's distant horn trembles through the stone floor.",
          },
        ],
      },
    ],
    production: {
      aspectRatio: "16:9",
      visualStyle: "3D animation",
      characterMode: "ai-generated",
      selectedCharacterIds: ["char-mira", "char-elian"],
      generateDialogueAudio: true,
      enableLipSync: true,
      preserveSceneContinuity: true,
      storyboardStatus: "draft",
      videoStatus: "ready",
      videoDuration: "06:42",
      videoResolution: "1080p",
      frames: [
        {
          id: "fr-1",
          number: 1,
          title: "01 · THE OBSERVATORY",
          shotType: "Wide establishing shot",
          prompt:
            "Moonlit cliffside observatory with cracked stone dome, cold swirling wind, cinematic 3D fantasy lighting, volumetric indigo fog.",
          icon: "clapper",
          generated: false,
          seedHue: 258,
        },
        {
          id: "fr-2",
          number: 2,
          title: "02 · THE MOVING STARS",
          shotType: "Overhead sky reveal",
          prompt:
            "Top-down view of glowing violet constellations sliding across a deep midnight sky to form the outline of an ancient doorway.",
          icon: "moon",
          generated: false,
          seedHue: 235,
        },
        {
          id: "fr-3",
          number: 3,
          title: "03 · MIRA FINDS THE MAP",
          shotType: "Medium character shot",
          prompt:
            "Young female cartographer Mira Sol illuminated by warm golden ink swirling across an antique celestial map inside the observatory.",
          icon: "compass",
          generated: false,
          seedHue: 272,
        },
        {
          id: "fr-4",
          number: 4,
          title: "04 · THE EMBER AWAKENS",
          shotType: "Close-up detail",
          prompt:
            "Extreme close-up of a living ember igniting inside engraved compass rings, crisp bokeh sparks, dramatic chiaroscuro rim light.",
          icon: "flame",
          generated: false,
          seedHue: 28,
        },
        {
          id: "fr-5",
          number: 5,
          title: "05 · ELIAN'S WARNING",
          shotType: "Two-shot dialogue",
          prompt:
            "Two-shot framing Mira Sol and quiet archivist Elian Voss beside tall stone pillars, tense lantern contrast, subtle breath vapor.",
          icon: "voice",
          generated: false,
          seedHue: 215,
        },
        {
          id: "fr-6",
          number: 6,
          title: "06 · THE DOORS SLAM",
          shotType: "Dynamic action frame",
          prompt:
            "Low-angle action shot as massive iron-bound observatory doors slam shut with dust plumes and a sharp violet backlight silhouette.",
          icon: "door",
          generated: false,
          seedHue: 290,
        },
      ],
    },
  },
  {
    id: "beyond-the-signal",
    title: "Beyond the Signal",
    tagline: "A message arrives from somewhere impossible.",
    prompt:
      "A lone deep-space relay technician intercepts a radio lullaby transmitted from a station destroyed thirty years ago.",
    genre: "Sci-Fi",
    format: "single",
    episodeCount: 1,
    duration: "5-10 min",
    language: "English",
    stageLabel: "STORYBOARD",
    progress: 42,
    progressColor: "blue",
    createdAt: "2026-12-12",
    updatedAt: "2026-12-22",
    outline: {
      synopsis:
        "During a routine solar storm shutdown, relay engineer Kai receives a crisp analog transmission carrying coordinates inside an uncharted dust nebula.",
      mainPlot:
        "Kai decodes the repeating broadcast while racing an automated decommission countdown.",
      subPlots: [
        "The station AI begins predicting Kai's spoken sentences half a second early.",
      ],
      characterArcs: [
        {
          name: "Kai Mercer",
          arc: "Learns to trust human intuition when every sensor insists the signal is noise.",
        },
      ],
      approved: true,
    },
    episodes: [
      {
        id: "bs-ep-1",
        number: 1,
        title: "Ghost frequency",
        status: "approved",
        followCtaEnabled: false,
        followCtaText: "Follow for more sci-fi shorts.",
        continuityPassed: true,
        continuityNote: "Single-story format verified.",
        scenes: [
          {
            id: "bs-sc-1",
            number: 1,
            title: "The midnight ping",
            slugline: "INT. RELAY STATION 09 — NIGHT",
            durationEst: "02:15 EST.",
            actionOpening:
              "Blue telemetry waveforms ripple across a silent console. One impossible needle spikes past the noise floor.",
            dialogue: [
              {
                id: "bs-dl-1",
                speaker: "KAI",
                line: "That frequency was retired before I was born.",
              },
            ],
            actionClosing:
              "A static hiss clears into the sound of rain against glass.",
          },
        ],
      },
    ],
    production: {
      aspectRatio: "16:9",
      visualStyle: "Real person",
      characterMode: "ai-avatar",
      selectedCharacterIds: ["char-kai"],
      generateDialogueAudio: true,
      enableLipSync: true,
      preserveSceneContinuity: true,
      storyboardStatus: "ready",
      videoStatus: "idle",
      videoDuration: "07:18",
      videoResolution: "1080p",
      frames: [
        {
          id: "bs-fr-1",
          number: 1,
          title: "01 · RELAY STATION",
          shotType: "Wide establishing shot",
          prompt: "Isolated orbital dish silhouetted against a deep teal nebula.",
          icon: "clapper",
          generated: true,
          seedHue: 210,
        },
        {
          id: "bs-fr-2",
          number: 2,
          title: "02 · THE WAVEFORM",
          shotType: "Macro screen shot",
          prompt: "Glowing analog oscilloscope pulsing in a dark cockpit.",
          icon: "voice",
          generated: true,
          seedHue: 200,
        },
        {
          id: "bs-fr-3",
          number: 3,
          title: "03 · NEBULA DRIFT",
          shotType: "Overhead exterior",
          prompt: "Slow drift over luminous silver dust clouds in deep space.",
          icon: "moon",
          generated: true,
          seedHue: 225,
        },
        {
          id: "bs-fr-4",
          number: 4,
          title: "04 · AIRLOCK LIGHT",
          shotType: "Close-up detail",
          prompt: "Amber warning strobe blinking along frosted bulkhead glass.",
          icon: "door",
          generated: false,
          seedHue: 32,
        },
        {
          id: "bs-fr-5",
          number: 5,
          title: "05 · FIRST DECODE",
          shotType: "Medium character shot",
          prompt: "Technician leaning close to a glowing coordinate sphere.",
          icon: "compass",
          generated: false,
          seedHue: 248,
        },
        {
          id: "bs-fr-6",
          number: 6,
          title: "06 · IGNITION",
          shotType: "Dynamic action frame",
          prompt: "Thruster bloom cutting across dark orbital debris.",
          icon: "flame",
          generated: false,
          seedHue: 24,
        },
      ],
    },
  },
  {
    id: "small-wonders",
    title: "Small Wonders",
    tagline: "Big ideas, told through little discoveries.",
    prompt:
      "An illustrated educational series explaining everyday physics through a curious young inventor and her rooftop workshop.",
    genre: "Educational",
    format: "episodic",
    episodeCount: 4,
    duration: "1-3 min",
    language: "English",
    stageLabel: "CHARACTERS",
    progress: 25,
    progressColor: "violet",
    createdAt: "2026-12-16",
    updatedAt: "2026-12-21",
    outline: {
      synopsis:
        "Each short episode turns a simple household curiosity—why soap bubbles shine, how shadows stretch, or why bridges hum—into a joyful visual experiment.",
      mainPlot:
        "Host Aria solves one neighborhood mystery per episode using playful 2D cutaway animations.",
      subPlots: [
        "A curious stray cat repeatedly interrupts the final measurement.",
      ],
      characterArcs: [
        {
          name: "Aria",
          arc: "Demonstrates how asking one extra 'why?' unlocks hidden science.",
        },
      ],
      approved: false,
    },
    episodes: [
      {
        id: "sw-ep-1",
        number: 1,
        title: "Why bubbles shine",
        status: "draft",
        followCtaEnabled: true,
        followCtaText: "Follow for another 2-minute wonder every Sunday!",
        continuityPassed: true,
        continuityNote: "Series intro episode ready for voiceover pacing.",
        scenes: [
          {
            id: "sw-sc-1",
            number: 1,
            title: "Morning light on the roof",
            slugline: "EXT. ROOFTOP WORKSHOP — MORNING",
            durationEst: "01:10 EST.",
            actionOpening:
              "Sunlight splinters through a shimmering soap film drifting over potted herbs.",
            dialogue: [
              {
                id: "sw-dl-1",
                speaker: "ARIA",
                line: "Soap has no color at all—so where did that rainbow come from?",
              },
            ],
            actionClosing:
              "The camera dives right inside the microscopic bubble wall.",
          },
        ],
      },
    ],
    production: {
      aspectRatio: "9:16",
      visualStyle: "2D animation",
      characterMode: "ai-avatar",
      selectedCharacterIds: ["char-aria"],
      generateDialogueAudio: true,
      enableLipSync: false,
      preserveSceneContinuity: true,
      storyboardStatus: "draft",
      videoStatus: "idle",
      videoDuration: "02:34",
      videoResolution: "1080p",
      frames: [
        {
          id: "sw-fr-1",
          number: 1,
          title: "01 · ROOFTOP MORNING",
          shotType: "Wide establishing shot",
          prompt: "Bright stylized 2D rooftop workshop bathed in golden sunlight.",
          icon: "clapper",
          generated: false,
          seedHue: 45,
        },
        {
          id: "sw-fr-2",
          number: 2,
          title: "02 · RAINBOW FILM",
          shotType: "Macro detail",
          prompt: "Iridescent soap bubble expanding toward the lens.",
          icon: "compass",
          generated: false,
          seedHue: 280,
        },
        {
          id: "sw-fr-3",
          number: 3,
          title: "03 · LIGHT WAVES",
          shotType: "Diagram cutaway",
          prompt: "Clean educational diagram showing bouncing light wavelengths.",
          icon: "moon",
          generated: false,
          seedHue: 210,
        },
        {
          id: "sw-fr-4",
          number: 4,
          title: "04 · THICK VS THIN",
          shotType: "Split frame",
          prompt: "Animated comparison of thin and thick bubble layers.",
          icon: "voice",
          generated: false,
          seedHue: 260,
        },
        {
          id: "sw-fr-5",
          number: 5,
          title: "05 · THE POP",
          shotType: "Slow motion",
          prompt: "High-speed burst of tiny sparkling droplets.",
          icon: "flame",
          generated: false,
          seedHue: 310,
        },
        {
          id: "sw-fr-6",
          number: 6,
          title: "06 · NEXT QUESTION",
          shotType: "Closing card",
          prompt: "Aria smiling beside her notebook with a new question mark.",
          icon: "door",
          generated: false,
          seedHue: 235,
        },
      ],
    },
  },
  {
    id: "velvet-clock",
    title: "The Velvet Clock",
    tagline: "Every chime buys one borrowed minute.",
    prompt:
      "A midnight watchmaker discovers a pocket watch that pauses conversations in a rainy 1940s harbor town.",
    genre: "Mystery",
    format: "episodic",
    episodeCount: 4,
    duration: "3-5 min",
    language: "English",
    stageLabel: "EXPORTED",
    progress: 100,
    progressColor: "blue",
    createdAt: "2026-12-01",
    updatedAt: "2026-12-19",
    outline: {
      synopsis:
        "Harbor watchmaker Viktor repairs an heirloom timepiece only to uncover a hidden auction ring operating between seconds.",
      mainPlot:
        "Trace the missing engraved key before dawn resets the harbor bells.",
      subPlots: ["A local jazz singer remembers every paused minute."],
      characterArcs: [
        {
          name: "Viktor Hale",
          arc: "Chooses honesty over buying back his own past.",
        },
      ],
      approved: true,
    },
    episodes: [
      {
        id: "vc-ep-1",
        number: 1,
        title: "One extra tick",
        status: "approved",
        followCtaEnabled: false,
        followCtaText: "Follow for the next mystery.",
        continuityPassed: true,
        continuityNote: "All episodes locked and exported.",
        scenes: [
          {
            id: "vc-sc-1",
            number: 1,
            title: "Rain on the awning",
            slugline: "EXT. HARBOR ALLEY — MIDNIGHT",
            durationEst: "02:00 EST.",
            actionOpening:
              "Rain freezes mid-air above a yellow streetlight as a brass watch ticks once inside Viktor's palm.",
            dialogue: [],
            actionClosing: "Only the neon sign keeps humming.",
          },
        ],
      },
    ],
    production: {
      aspectRatio: "16:9",
      visualStyle: "Real person",
      characterMode: "ai-generated",
      selectedCharacterIds: ["char-mira"],
      generateDialogueAudio: true,
      enableLipSync: true,
      preserveSceneContinuity: true,
      storyboardStatus: "ready",
      videoStatus: "ready",
      videoDuration: "04:12",
      videoResolution: "1080p",
      frames: [
        {
          id: "vc-fr-1",
          number: 1,
          title: "01 · RAINY ALLEY",
          shotType: "Wide establishing shot",
          prompt: "Noir harbor street bathed in misty amber reflections.",
          icon: "clapper",
          generated: true,
          seedHue: 220,
        },
      ],
    },
  },
];

export const INITIAL_CHARACTERS: StoryCharacter[] = [
  {
    id: "char-mira",
    projectId: "the-last-ember",
    initials: "MS",
    name: "Mira Sol",
    role: "PROTAGONIST",
    description: "A curious cartographer with a map that changes the stars.",
    source: "ai-generated",
    avatarColor: "#8b5cf6",
  },
  {
    id: "char-elian",
    projectId: "the-last-ember",
    initials: "EV",
    name: "Elian Voss",
    role: "ALLY",
    description: "A quiet archivist who knows more than he reveals.",
    source: "uploaded",
    avatarColor: "#2563eb",
  },
  {
    id: "char-ash-king",
    projectId: "the-last-ember",
    initials: "TAK",
    name: "The Ash King",
    role: "ANTAGONIST",
    description: "A ruler bound to the last surviving ember.",
    source: "ai-generated",
    avatarColor: "#9333ea",
  },
  {
    id: "char-pip",
    projectId: "the-last-ember",
    initials: "P",
    name: "Pip",
    role: "COMPANION",
    description: "A tiny mechanical bird with a memory of its own.",
    source: "ai-generated",
    avatarColor: "#2d2d37",
  },
  {
    id: "char-oracle",
    projectId: "the-last-ember",
    initials: "TO",
    name: "The Oracle",
    role: "SUPPORTING",
    description: "A keeper of forgotten histories and impossible futures.",
    source: "uploaded",
    avatarColor: "#2d2d37",
  },
  {
    id: "char-nara",
    projectId: "the-last-ember",
    initials: "N",
    name: "Nara",
    role: "SUPPORTING",
    description: "A scout whose loyalties shift with the wind.",
    source: "ai-generated",
    avatarColor: "#2d2d37",
  },
  {
    id: "char-kai",
    projectId: "beyond-the-signal",
    initials: "KM",
    name: "Kai Mercer",
    role: "PROTAGONIST",
    description: "A calm deep-space relay engineer chasing an impossible voice.",
    source: "uploaded",
    avatarColor: "#1d4ed8",
  },
  {
    id: "char-aria",
    projectId: "small-wonders",
    initials: "A",
    name: "Aria",
    role: "AVATAR",
    description: "A curious rooftop inventor avatar built for no-face explainers.",
    source: "ai-generated",
    avatarColor: "#6d28d9",
  },
];

export const INITIAL_CHANNELS: SocialChannel[] = [
  {
    id: "youtube",
    code: "YT",
    name: "YouTube",
    connected: true,
    handle: "@storyverse.studio",
    color: "#8b5cf6",
  },
  {
    id: "instagram",
    code: "IG",
    name: "Instagram",
    connected: true,
    handle: "@storyverse.reels",
    color: "#2563eb",
  },
  {
    id: "facebook",
    code: "FB",
    name: "Facebook",
    connected: false,
    handle: "",
    color: "#3f3f4c",
  },
];

export const INITIAL_SCHEDULE: ReleaseSchedule = {
  mode: "single",
  day: "Fri",
  time: "18:00",
  timezone: "IST",
  publishedEpisodes: [],
};

export const STORY_TEMPLATES: StoryTemplate[] = [
  {
    id: "tpl-fantasy-map",
    title: "The Celestial Cartographer",
    genre: "Fantasy",
    format: "episodic",
    episodes: 6,
    duration: "3-5 min",
    description: "A mythic quest where shifting constellations expose a kingdom's buried secret.",
    prompt:
      "A young cartographer discovers that the stars are moving to reveal a hidden map leading to the last ember keeping her frozen kingdom alive.",
  },
  {
    id: "tpl-scifi-signal",
    title: "Deep-Space Echo",
    genre: "Sci-Fi",
    format: "single",
    episodes: 1,
    duration: "5-10 min",
    description: "Tight atmospheric sci-fi thriller designed for high-retention YouTube storytelling.",
    prompt:
      "A lone deep-space relay engineer receives a distress transmission sent from her own station forty-eight hours in the future.",
  },
  {
    id: "tpl-edu-explainer",
    title: "60-Second Curiosity Series",
    genre: "Educational",
    format: "episodic",
    episodes: 4,
    duration: "1-3 min",
    description: "No-face AI avatar shorts that turn complex science concepts into vivid stories.",
    prompt:
      "An illustrated rooftop guide breaks down everyday physics mysteries using playful visual analogies and surprise experiments.",
  },
  {
    id: "tpl-promo-launch",
    title: "Founder Product Story",
    genre: "Promotional",
    format: "single",
    episodes: 1,
    duration: "1-3 min",
    description: "Narrative-led product launch film with crisp problem-to-solution pacing.",
    prompt:
      "A tired independent creator spends all night juggling five disconnected apps until one unified studio turns a rough napkin sketch into a published film.",
  },
  {
    id: "tpl-thriller-clock",
    title: "Midnight Harbor Mystery",
    genre: "Thriller",
    format: "episodic",
    episodes: 4,
    duration: "3-5 min",
    description: "Cliffhanger-driven mystery engineered for weekly scheduled releases.",
    prompt:
      "Every midnight the harbor bell chimes thirteen times, and one forgotten letter appears on the watchmaker's desk predicting the next disappearance.",
  },
  {
    id: "tpl-romcom-cafe",
    title: "Wrong Order, Right Train",
    genre: "RomCom",
    format: "single",
    episodes: 1,
    duration: "3-5 min",
    description: "Warm character-first romantic comedy built for vertical reels and short films.",
    prompt:
      "Two competitive architects keep swapping identical coffee cups on the 8:10 express train until they realize they are pitching the same rooftop garden.",
  },
];

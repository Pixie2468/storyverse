import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/home";
import { PageHeader } from "~/components/app-shell";
import {
  IconArrowRight,
  IconBookOpen,
  IconChevronRight,
  IconClapperboard,
  IconFileText,
  IconPlus,
  IconTrendUp,
} from "~/components/icons";
import { useStoryVerse } from "~/context/storyverse-context";
import type { StoryProject } from "~/data/seed";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Overview — Story Verse" },
    {
      name: "description",
      content: "AI story-to-video workspace for scripts, characters, storyboards, and publishing.",
    },
  ];
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function routeForStage(project: StoryProject): string {
  const stage = project.stageLabel.toUpperCase();
  if (stage.includes("CHARACTER")) return "/character-vault";
  if (stage.includes("STORYBOARD")) return "/production-studio";
  if (stage.includes("EXPORT")) return "/distribution";
  return "/script-studio";
}

const WORKFLOW_STEPS = [
  {
    num: "01",
    label: "STORY",
    desc: "Premise, genre & worldbuilding",
    to: "/story-creation",
    bg: "bg-[#7c3aed]",
    Icon: IconBookOpen,
  },
  {
    num: "02",
    label: "SCRIPT",
    desc: "Scene dialogue & continuity",
    to: "/script-studio",
    bg: "bg-[#2563eb]",
    Icon: IconFileText,
  },
  {
    num: "03",
    label: "VIDEO",
    desc: "Storyboards, voice & render",
    to: "/production-studio",
    bg: "bg-[#9333ea]",
    Icon: IconClapperboard,
  },
];

export default function Home() {
  const { projects, metrics, setActiveProjectId } = useStoryVerse();
  const navigate = useNavigate();

  const latestProjects = projects.slice(0, 3);

  const handleOpenProject = (project: StoryProject) => {
    setActiveProjectId(project.id);
    navigate(routeForStage(project));
  };

  return (
    <div>
      <PageHeader
        eyebrow="WORKSPACE / OVERVIEW"
        title="Your next story starts here."
        subtitle="Turn a spark of an idea into a story worth watching."
        right={
          <Link to="/story-creation" className="sv-btn-primary">
            <IconPlus className="w-4 h-4" />
            <span>Create new story</span>
          </Link>
        }
      />

      {/* Hero Card */}
      <section className="rounded-2xl border border-[#2a2a33] bg-gradient-to-br from-[#20192d] via-[#1a1821] to-[#17171d] p-6 sm:p-8 lg:p-9 grid lg:grid-cols-[1.2fr_0.95fr] gap-8 items-center">
        <div>
          <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#a78bfa] mb-4">
            Your creative workspace
          </p>
          <h2 className="font-editorial text-[2.5rem] sm:text-[3.15rem] leading-[1.04] font-semibold tracking-[-0.02em] text-white">
            Imagine it.
            <br />
            Script it. See it.
          </h2>
          <p className="mt-5 text-[14.5px] leading-relaxed text-[#b4b4c0] max-w-[440px]">
            Start with one idea. STORY VERSE helps shape the plot, build
            characters, and bring every scene to life.
          </p>
          <Link to="/story-creation" className="sv-btn-primary mt-6">
            <span>Start with an idea</span>
            <IconArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div>
          <p className="sv-eyebrow mb-3.5">AI-powered workflow</p>
          <div className="space-y-3">
            {WORKFLOW_STEPS.map(({ num, label, desc, to, bg, Icon }) => (
              <Link
                key={num}
                to={to}
                className="group flex items-center gap-4 p-4 rounded-xl border border-[#2e2e39] bg-[#14141a]/85 hover:bg-[#1b1b24] hover:border-[#424252] transition-all"
              >
                <div
                  className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center text-white shrink-0 shadow-md`}
                >
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold tracking-[0.1em] uppercase text-white">
                    {num} {label}
                  </div>
                  <div className="text-[12.5px] text-[#a1a1aa] mt-0.5 truncate">
                    {desc}
                  </div>
                </div>
                <IconChevronRight className="w-4 h-4 text-[#71717a] group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Metrics */}
      <section className="mt-9">
        <h2 className="font-editorial text-[1.45rem] font-medium text-white">
          Your workspace
        </h2>
        <p className="text-[13px] text-[#8b8b98] mt-0.5">
          A quick look at what you&apos;re creating.
        </p>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <div className="sv-card p-5">
            <div className="text-[1.9rem] font-semibold tracking-tight text-white tabular-nums leading-none">
              {pad2(metrics.activeProjects)}
            </div>
            <div className="text-[13px] text-[#d4d4dc] mt-3">Active projects</div>
            <div className="flex items-center gap-1.5 text-[11.5px] text-[#9ca3af] mt-1.5">
              <IconTrendUp className="w-3.5 h-3.5 text-[#a78bfa]" />
              <span>2 this month</span>
            </div>
          </div>

          <div className="sv-card p-5">
            <div className="text-[1.9rem] font-semibold tracking-tight text-white tabular-nums leading-none">
              {pad2(metrics.scriptsDrafted)}
            </div>
            <div className="text-[13px] text-[#d4d4dc] mt-3">Scripts drafted</div>
            <div className="text-[11.5px] text-[#71717a] mt-1.5">
              Across {Math.max(1, projects.length - 1)} stories
            </div>
          </div>

          <div className="sv-card p-5">
            <div className="text-[1.9rem] font-semibold tracking-tight text-white tabular-nums leading-none">
              {pad2(metrics.charactersSaved)}
            </div>
            <div className="text-[13px] text-[#d4d4dc] mt-3">
              Characters saved
            </div>
            <div className="text-[11.5px] text-[#71717a] mt-1.5">
              Ready to reuse
            </div>
          </div>

          <div className="sv-card p-5">
            <div className="text-[1.9rem] font-semibold tracking-tight text-white tabular-nums leading-none">
              {pad2(metrics.videosExported)}
            </div>
            <div className="text-[13px] text-[#d4d4dc] mt-3">Videos exported</div>
            <div className="text-[11.5px] text-[#71717a] mt-1.5">
              1080p MP4 masters
            </div>
          </div>
        </div>
      </section>

      {/* Latest Work */}
      <section className="mt-9">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-editorial text-[1.45rem] font-medium text-white">
              Your latest work
            </h2>
            <p className="text-[13px] text-[#8b8b98] mt-0.5">
              Pick up where you left off
            </p>
          </div>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#a78bfa] hover:text-[#c4b5fd] transition-colors shrink-0"
          >
            <span>View all projects</span>
            <IconArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mt-4">
          {latestProjects.map((project) => {
            const barColor =
              project.progressColor === "blue"
                ? "bg-[#2563eb]"
                : project.progressColor === "violet"
                  ? "bg-[#7c3aed]"
                  : "bg-[#8b5cf6]";
            const epText =
              project.format === "single"
                ? "1 STORY"
                : `${project.episodeCount} EPISODES`;

            return (
              <div
                key={project.id}
                className="sv-card p-5 flex flex-col justify-between hover:border-[#3c3c4b] transition-colors"
              >
                <div>
                  <p className="sv-eyebrow text-[10.5px]">
                    {project.genre.toUpperCase()} · {epText}
                  </p>
                  <h3 className="font-editorial text-[1.55rem] leading-tight text-white mt-2">
                    {project.title}
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#a1a1aa] mt-2 line-clamp-2">
                    {project.tagline}
                  </p>
                </div>

                <div className="mt-6">
                  <div className="flex items-center justify-between text-[10.5px] font-medium tracking-[0.08em] uppercase mb-2">
                    <span className="text-[#8b8b98]">{project.stageLabel}</span>
                    <span className="text-[#d4d4dc] tabular-nums">
                      {project.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#24242d] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor} transition-all duration-300`}
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>

                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleOpenProject(project)}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
                    >
                      <span>Open project</span>
                      <IconArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

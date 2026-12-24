import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/projects";
import { PageHeader } from "~/components/app-shell";
import {
  IconArrowRight,
  IconPlus,
  IconSearch,
  IconTrash,
} from "~/components/icons";
import { useStoryVerse } from "~/context/storyverse-context";
import type { StoryProject } from "~/data/seed";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "My Projects — Story Verse" },
    {
      name: "description",
      content: "Browse, search, and jump back into all your Story Verse projects.",
    },
  ];
}

export default function ProjectsPage() {
  const {
    projects,
    activeProject,
    setActiveProjectId,
    deleteProject,
  } = useStoryVerse();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState("ALL");

  const genres = useMemo(() => {
    const unique = Array.from(new Set(projects.map((p) => p.genre)));
    return ["ALL", ...unique];
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (genreFilter !== "ALL" && p.genre !== genreFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.genre.toLowerCase().includes(q)
      );
    });
  }, [projects, query, genreFilter]);

  const openAt = (project: StoryProject, target: string) => {
    setActiveProjectId(project.id);
    navigate(target);
  };

  return (
    <div>
      <PageHeader
        eyebrow="LIBRARY / MY PROJECTS"
        title="Your story library."
        subtitle="Jump back into scripts, character vaults, storyboards, or finished masters."
        right={
          <Link to="/story-creation" className="sv-btn-primary">
            <IconPlus className="w-4 h-4" />
            <span>Create new story</span>
          </Link>
        }
      />

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="relative w-full sm:w-80">
          <IconSearch className="w-4 h-4 text-[#71717a] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#16161c] border border-[#2a2a33] focus:border-[#8b5cf6] focus:outline-none text-sm text-white placeholder-[#71717a]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {genres.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenreFilter(g)}
              className={`px-3.5 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                genreFilter === g
                  ? "bg-[#7c3aed] border-[#9f75ff] text-white"
                  : "bg-[#1a1a21] border-[#2e2e39] text-[#b4b4c0] hover:text-white"
              }`}
            >
              {g === "ALL" ? "All" : g}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((project) => {
          const isActive = project.id === activeProject.id;
          const barColor =
            project.progressColor === "blue"
              ? "bg-[#2563eb]"
              : "bg-[#8b5cf6]";

          return (
            <article
              key={project.id}
              className={`sv-card p-5 flex flex-col justify-between transition-colors ${
                isActive ? "border-[#7c3aed]/70" : "hover:border-[#3d3d4c]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="sv-eyebrow text-[10px]">
                    {project.genre.toUpperCase()} ·{" "}
                    {project.format === "single"
                      ? "1 STORY"
                      : `${project.episodeCount} EPISODES`}
                  </p>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteProject(project.id)}
                      className="text-[#52525e] hover:text-[#f87171] transition-colors cursor-pointer"
                      aria-label={`Delete ${project.title}`}
                    >
                      <IconTrash className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <h2 className="font-editorial text-[1.5rem] text-white mt-2 leading-tight">
                  {project.title}
                </h2>
                <p className="text-[13px] text-[#a1a1aa] mt-1.5 line-clamp-2 leading-relaxed">
                  {project.tagline}
                </p>

                <div className="mt-5">
                  <div className="flex items-center justify-between text-[10.5px] font-medium tracking-[0.08em] uppercase mb-1.5">
                    <span className="text-[#8b8b98]">{project.stageLabel}</span>
                    <span className="text-[#d4d4dc] tabular-nums">
                      {project.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#24242d] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3.5 border-t border-[#24242d] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] text-[#8b8b98]">
                  <button
                    type="button"
                    onClick={() => openAt(project, "/script-studio")}
                    className="hover:text-white cursor-pointer"
                  >
                    Script
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => openAt(project, "/production-studio")}
                    className="hover:text-white cursor-pointer"
                  >
                    Storyboard
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => openAt(project, "/distribution")}
                    className="hover:text-white cursor-pointer"
                  >
                    Publish
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => openAt(project, "/script-studio")}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#a78bfa] hover:text-white cursor-pointer"
                >
                  <span>Open</span>
                  <IconArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="sv-card p-10 text-center">
          <p className="font-editorial text-xl text-white">No projects found</p>
          <p className="text-sm text-[#8b8b98] mt-1">
            Try clearing your search or start a fresh story.
          </p>
        </div>
      )}
    </div>
  );
}

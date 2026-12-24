import { useMemo, useState } from "react";
import type { Route } from "./+types/character-vault";
import { PageHeader } from "~/components/app-shell";
import {
  IconArrowRight,
  IconPlus,
  IconShieldCheck,
  IconTrash,
  IconUpload,
} from "~/components/icons";
import { Modal } from "~/components/modal";
import { useStoryVerse } from "~/context/storyverse-context";
import type {
  CharacterRole,
  CharacterSource,
  StoryCharacter,
} from "~/data/seed";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Character Vault — Story Verse" },
    {
      name: "description",
      content: "Manage consistent characters, uploaded references, and AI avatars across episodes.",
    },
  ];
}

type FilterMode = "all" | "ai-generated" | "uploaded";

const ROLE_OPTIONS: CharacterRole[] = [
  "PROTAGONIST",
  "ALLY",
  "ANTAGONIST",
  "COMPANION",
  "SUPPORTING",
  "AVATAR",
];

const AVATAR_SWATCHES = [
  "#8b5cf6",
  "#2563eb",
  "#9333ea",
  "#4f46e5",
  "#0ea5e9",
  "#2d2d37",
];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function makeInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CH";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join("");
}

export default function CharacterVault() {
  const {
    projects,
    activeProject,
    characters,
    upsertCharacter,
    deleteCharacter,
    setActiveProjectId,
  } = useStoryVerse();

  const [filter, setFilter] = useState<FilterMode>("all");
  const [scopeProjectOnly, setScopeProjectOnly] = useState(false);
  const [editing, setEditing] = useState<StoryCharacter | null>(null);
  const [isNew, setIsNew] = useState(false);

  const scopedCharacters = useMemo(() => {
    return scopeProjectOnly
      ? characters.filter((c) => c.projectId === activeProject.id)
      : characters;
  }, [characters, scopeProjectOnly, activeProject.id]);

  const counts = useMemo(() => {
    const ai = scopedCharacters.filter(
      (c) => c.source === "ai-generated" || c.source === "ai-avatar",
    ).length;
    const uploaded = scopedCharacters.filter(
      (c) => c.source === "uploaded",
    ).length;
    return { all: scopedCharacters.length, ai, uploaded };
  }, [scopedCharacters]);

  const visibleCharacters = useMemo(() => {
    if (filter === "ai-generated") {
      return scopedCharacters.filter(
        (c) => c.source === "ai-generated" || c.source === "ai-avatar",
      );
    }
    if (filter === "uploaded") {
      return scopedCharacters.filter((c) => c.source === "uploaded");
    }
    return scopedCharacters;
  }, [scopedCharacters, filter]);

  const openCreateModal = () => {
    setIsNew(true);
    setEditing({
      id: `char-${Date.now()}`,
      projectId: activeProject.id,
      initials: "NC",
      name: "",
      role: "SUPPORTING",
      description: "",
      source: "ai-generated",
      avatarColor: "#8b5cf6",
    });
  };

  const openEditModal = (char: StoryCharacter) => {
    setIsNew(false);
    setEditing({ ...char });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setEditing({
          ...editing,
          imageUrl: reader.result,
          source: "uploaded",
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    upsertCharacter({
      ...editing,
      name: editing.name.trim(),
      initials: makeInitials(editing.name),
      description:
        editing.description.trim() ||
        "Consistent character reference attached to this story.",
    });
    setEditing(null);
  };

  return (
    <div>
      <PageHeader
        eyebrow="WORKSPACE / CHARACTER PROFILE"
        title="Meet the cast of your story."
        subtitle="Create consistent characters, manage their visual references, and reuse them across episodes."
        right={
          <>
            <span className="sv-step-pill">STEP 03 · CAST</span>
            <button
              type="button"
              onClick={openCreateModal}
              className="sv-btn-primary py-2 px-4 text-[13px]"
            >
              <IconPlus className="w-4 h-4" />
              <span>Create character</span>
            </button>
          </>
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="sv-eyebrow text-[10.5px] mr-1">All characters</span>

          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-3.5 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer tabular-nums ${
              filter === "all"
                ? "bg-[#7c3aed] border-[#9f75ff] text-white"
                : "bg-[#1a1a21] border-[#2e2e39] text-[#b4b4c0] hover:text-white"
            }`}
          >
            All {pad2(counts.all)}
          </button>

          <button
            type="button"
            onClick={() => setFilter("ai-generated")}
            className={`px-3.5 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer tabular-nums ${
              filter === "ai-generated"
                ? "bg-[#7c3aed] border-[#9f75ff] text-white"
                : "bg-[#1a1a21] border-[#2e2e39] text-[#b4b4c0] hover:text-white"
            }`}
          >
            AI generated {pad2(counts.ai)}
          </button>

          <button
            type="button"
            onClick={() => setFilter("uploaded")}
            className={`px-3.5 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer tabular-nums ${
              filter === "uploaded"
                ? "bg-[#7c3aed] border-[#9f75ff] text-white"
                : "bg-[#1a1a21] border-[#2e2e39] text-[#b4b4c0] hover:text-white"
            }`}
          >
            Uploaded {pad2(counts.uploaded)}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setScopeProjectOnly((v) => !v)}
          className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#a78bfa] hover:text-white transition-colors cursor-pointer"
          title="Toggle filtering by active project"
        >
          {activeProject.title.toUpperCase()} ·{" "}
          {scopeProjectOnly ? "PROJECT ONLY" : "CAST"}
        </button>
      </div>

      {/* Character Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleCharacters.map((char) => {
          const sourceLabel =
            char.source === "uploaded"
              ? "UPLOADED PROFILE"
              : char.source === "ai-avatar"
                ? "AI AVATAR"
                : "AI GENERATED";

          return (
            <article
              key={char.id}
              className="sv-card p-5 flex flex-col justify-between hover:border-[#3d3d4d] transition-colors"
            >
              <div>
                <div className="flex items-start gap-3.5">
                  {char.imageUrl ? (
                    <img
                      src={char.imageUrl}
                      alt={char.name}
                      className="w-11 h-11 rounded-full object-cover border border-[#3a3a46] shrink-0"
                    />
                  ) : (
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center text-[11px] font-bold tracking-wider text-white shrink-0 border border-white/10"
                      style={{ backgroundColor: char.avatarColor }}
                    >
                      {char.initials}
                    </div>
                  )}

                  <div className="min-w-0 pt-0.5">
                    <div className="text-[10px] font-medium tracking-[0.12em] uppercase text-[#8b8b98]">
                      {char.role}
                    </div>
                    <h2 className="font-editorial text-[1.4rem] leading-tight text-white mt-0.5 truncate">
                      {char.name}
                    </h2>
                  </div>
                </div>

                <p className="text-[13px] leading-relaxed text-[#a1a1aa] mt-4">
                  {char.description}
                </p>
              </div>

              <div className="mt-6 pt-3.5 border-t border-[#24242d] flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold tracking-[0.11em] uppercase text-[#8b8b98]">
                  {sourceLabel}
                </span>
                <button
                  type="button"
                  onClick={() => openEditModal(char)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
                >
                  <span>Edit profile</span>
                  <IconArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {visibleCharacters.length === 0 && (
        <div className="sv-card p-10 text-center">
          <p className="font-editorial text-xl text-white">
            No characters match this filter yet.
          </p>
          <p className="text-sm text-[#8b8b98] mt-1">
            Create an AI-generated character, upload a profile, or add a no-face
            avatar.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="sv-btn-primary mt-4 text-xs"
          >
            <IconPlus className="w-4 h-4" />
            <span>Create character</span>
          </button>
        </div>
      )}

      {/* Bottom Consistency Banner */}
      <div className="mt-6 rounded-xl border border-[#2a2a33] bg-[#16161c] px-5 py-4 flex items-center gap-3 text-[12.5px] text-[#a1a1aa]">
        <IconShieldCheck className="w-4.5 h-4.5 text-[#a78bfa] shrink-0" />
        <span>
          Character consistency is shared across scenes and episodes. Reference
          images and profile details stay attached to this project.
        </span>
      </div>

      {/* Create / Edit Character Modal */}
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        eyebrow="CHARACTER VAULT"
        title={isNew ? "Create character" : `Edit ${editing?.name ?? ""}`}
        subtitle="Attach AI-generated characters, uploaded PNG/JPG profiles, or no-face AI avatars."
        maxWidthClass="max-w-lg"
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "ai-generated", label: "AI generated" },
                  { id: "uploaded", label: "Upload profile" },
                  { id: "ai-avatar", label: "AI avatar" },
                ] as { id: CharacterSource; label: string }[]
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setEditing({ ...editing, source: mode.id })}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    editing.source === mode.id
                      ? "bg-[#211834] border-[#8b5cf6] text-white"
                      : "bg-[#131318] border-[#2a2a33] text-[#a1a1aa] hover:text-white"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="sv-eyebrow text-[10px] block mb-1.5">
                  Character name
                </label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                  placeholder="e.g. Mira Sol"
                  className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
                />
              </div>

              <div>
                <label className="sv-eyebrow text-[10px] block mb-1.5">
                  Role
                </label>
                <select
                  value={editing.role}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      role: e.target.value as CharacterRole,
                    })
                  }
                  className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r} className="bg-[#17171c]">
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="sv-eyebrow text-[10px] block mb-1.5">
                Attached project
              </label>
              <select
                value={editing.projectId}
                onChange={(e) => {
                  setEditing({ ...editing, projectId: e.target.value });
                  setActiveProjectId(e.target.value);
                }}
                className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#17171c]">
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="sv-eyebrow text-[10px] block mb-1.5">
                Visual &amp; story profile
              </label>
              <textarea
                rows={3}
                value={editing.description}
                onChange={(e) =>
                  setEditing({ ...editing, description: e.target.value })
                }
                placeholder="Describe appearance, wardrobe cues, personality, or avatar voice tone..."
                className="w-full rounded-lg bg-[#0d0d11] border border-[#2f2f3c] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#8b5cf6]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div>
                <span className="sv-eyebrow text-[10px] block mb-2">
                  Badge accent
                </span>
                <div className="flex items-center gap-2">
                  {AVATAR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() =>
                        setEditing({ ...editing, avatarColor: swatch })
                      }
                      className={`w-6 h-6 rounded-full cursor-pointer border-2 transition-transform ${
                        editing.avatarColor === swatch
                          ? "border-white scale-110"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: swatch }}
                      aria-label={`Choose color ${swatch}`}
                    />
                  ))}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#3a3a46] bg-[#1a1a22] hover:bg-[#23232e] text-xs font-medium text-white cursor-pointer">
                <IconUpload className="w-3.5 h-3.5 text-[#a78bfa]" />
                <span>Upload PNG / JPG</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {editing.imageUrl && (
              <div className="flex items-center gap-3 p-2.5 rounded-lg border border-[#2a2a33] bg-[#131318]">
                <img
                  src={editing.imageUrl}
                  alt="Preview"
                  className="w-12 h-12 rounded-lg object-cover"
                />
                <span className="text-xs text-[#a1a1aa] flex-1">
                  Reference image attached
                </span>
                <button
                  type="button"
                  onClick={() => setEditing({ ...editing, imageUrl: undefined })}
                  className="text-xs text-[#f87171] hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-[#262630] flex items-center justify-between gap-3">
              {!isNew ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteCharacter(editing.id);
                    setEditing(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f87171] hover:text-[#fca5a5] cursor-pointer"
                >
                  <IconTrash className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="sv-btn-secondary py-2 px-4 text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="sv-btn-primary py-2 px-5 text-xs">
                  Save character
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

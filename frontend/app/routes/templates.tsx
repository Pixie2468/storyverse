import { useNavigate } from "react-router";
import type { Route } from "./+types/templates";
import { PageHeader } from "~/components/app-shell";
import { IconArrowRight, IconSparkles } from "~/components/icons";
import { useStoryVerse } from "~/context/storyverse-context";
import { STORY_TEMPLATES, type StoryTemplate } from "~/data/seed";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Templates — Story Verse" },
    {
      name: "description",
      content: "Kickstart your next video story with curated genre blueprints.",
    },
  ];
}

export default function TemplatesPage() {
  const { setTemplatePrefill, notify } = useStoryVerse();
  const navigate = useNavigate();

  const handleUseTemplate = (tpl: StoryTemplate) => {
    setTemplatePrefill({
      prompt: tpl.prompt,
      genre: tpl.genre,
      format: tpl.format,
      episodeCount: tpl.episodes,
      duration: tpl.duration,
    });
    notify(`Loaded "${tpl.title}" blueprint into Story Creation`);
    navigate("/story-creation");
  };

  return (
    <div>
      <PageHeader
        eyebrow="LIBRARY / TEMPLATES"
        title="Start with a proven blueprint."
        subtitle="Pick a narrative structure tuned for YouTube, Reels, Shorts, and episodic series."
      />

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {STORY_TEMPLATES.map((tpl) => (
          <article
            key={tpl.id}
            className="sv-card p-6 flex flex-col justify-between hover:border-[#4b3c6c] transition-colors"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.09em] uppercase bg-[#221a35] border border-[#4c3a7a] text-[#c4b5fd]">
                  {tpl.genre}
                </span>
                <span className="text-[11px] text-[#71717a] font-mono">
                  {tpl.format === "single"
                    ? "1 STORY"
                    : `${tpl.episodes} EP`} · {tpl.duration}
                </span>
              </div>

              <h2 className="font-editorial text-[1.45rem] text-white mt-3.5 leading-tight">
                {tpl.title}
              </h2>
              <p className="text-[13px] leading-relaxed text-[#a1a1aa] mt-2">
                {tpl.description}
              </p>

              <p className="mt-4 p-3 rounded-xl bg-[#121217] border border-[#24242d] text-[12px] leading-relaxed text-[#8b8b98] italic">
                &ldquo;{tpl.prompt}&rdquo;
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleUseTemplate(tpl)}
              className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#3a3052] bg-[#1e182e] hover:bg-[#2a2142] text-[13px] font-medium text-white transition-colors cursor-pointer"
            >
              <IconSparkles className="w-3.5 h-3.5 text-[#c4b5fd]" />
              <span>Use template</span>
              <IconArrowRight className="w-3.5 h-3.5" />
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

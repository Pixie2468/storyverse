import { useState, type ReactNode } from "react";
import { NavLink, Outlet } from "react-router";
import {
  IconCheck,
  IconCheckCircle,
  IconGrid,
  IconLayers,
  IconMenu,
  IconX,
} from "~/components/icons";
import { Modal } from "~/components/modal";
import { useStoryVerse } from "~/context/storyverse-context";

const WORKSPACE_LINKS = [
  { num: "01", label: "Overview", to: "/" },
  { num: "02", label: "Story Creation", to: "/story-creation" },
  { num: "03", label: "Script Studio", to: "/script-studio" },
  { num: "04", label: "Character Vault", to: "/character-vault" },
  { num: "05", label: "Production Studio", to: "/production-studio" },
  { num: "06", label: "Distribution Centre", to: "/distribution" },
];

const LIBRARY_LINKS = [
  { label: "My projects", to: "/projects", Icon: IconGrid },
  { label: "Templates", to: "/templates", Icon: IconLayers },
];

function SidebarContent({
  onNavigate,
  onOpenPlans,
}: {
  onNavigate?: () => void;
  onOpenPlans: () => void;
}) {
  return (
    <div className="flex flex-col h-full bg-[#0d0d11] text-[#f4f4f6]">
      {/* Brand */}
      <div className="px-5 pt-5 pb-6 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#9366ff] to-[#6d28d9] flex items-center justify-center shrink-0 shadow-lg shadow-[#7c3aed]/25">
          <span className="text-xs font-bold tracking-wider text-white">SV</span>
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold tracking-[0.12em] text-white leading-tight">
            STORY VERSE
          </div>
          <div className="text-[10px] tracking-[0.12em] text-[#71717a] uppercase mt-0.5 leading-tight">
            AI Story-to-Video
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 overflow-y-auto">
        <div className="px-3 mb-2 text-[10px] font-medium tracking-[0.14em] uppercase text-[#71717a]">
          Workspace
        </div>
        <ul className="space-y-0.5">
          {WORKSPACE_LINKS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === "/"}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] transition-colors border ${
                    isActive
                      ? "bg-[#1e1e26] border-[#343440] text-white font-medium"
                      : "border-transparent text-[#a1a1aa] hover:text-white hover:bg-[#16161d]"
                  }`
                }
              >
                <span className="text-[11px] font-mono text-[#71717a] w-5 shrink-0">
                  {item.num}
                </span>
                <span className="truncate">{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="px-3 mt-7 mb-2 text-[10px] font-medium tracking-[0.14em] uppercase text-[#71717a]">
          Library
        </div>
        <ul className="space-y-0.5">
          {LIBRARY_LINKS.map(({ label, to, Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] transition-colors border ${
                    isActive
                      ? "bg-[#1e1e26] border-[#343440] text-white font-medium"
                      : "border-transparent text-[#a1a1aa] hover:text-white hover:bg-[#16161d]"
                  }`
                }
              >
                <Icon className="w-4 h-4 text-[#8b8b98] shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Upgrade Card */}
      <div className="px-4 pt-4">
        <div className="rounded-xl border border-[#2a2a33] bg-[#141419] p-4">
          <div className="text-[13px] font-semibold text-white">
            Create without limits
          </div>
          <p className="text-[11.5px] leading-relaxed text-[#8b8b98] mt-1">
            More generations, longer videos and team workflows.
          </p>
          <button
            type="button"
            onClick={onOpenPlans}
            className="mt-3 w-full py-2 px-3 rounded-lg border border-[#3a3a46] bg-[#1c1c23] hover:bg-[#25252f] text-[12px] font-medium text-white transition-colors cursor-pointer"
          >
            Explore plans
          </button>
        </div>
      </div>

      {/* User Footer */}
      <div className="mt-4 px-4 py-4 border-t border-[#22222a] flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#8b5cf6] to-[#6d28d9] flex items-center justify-center text-[11px] font-bold text-white shrink-0">
          AP
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-white leading-tight truncate">
            Aditya
          </div>
          <div className="text-[11.5px] text-[#71717a] leading-tight mt-0.5 truncate">
            Free workspace
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const { toast, dismissToast, notify } = useStoryVerse();

  return (
    <div className="min-h-screen flex bg-[#111115] text-[#f4f4f6]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 border-r border-[#22222a] sticky top-0 h-screen">
        <SidebarContent onOpenPlans={() => setPlansOpen(true)} />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full border-r border-[#2a2a33]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 p-2 rounded-lg text-[#a1a1aa] hover:text-white hover:bg-[#1e1e26] cursor-pointer"
              aria-label="Close navigation"
            >
              <IconX className="w-4 h-4" />
            </button>
            <SidebarContent
              onNavigate={() => setMobileOpen(false)}
              onOpenPlans={() => {
                setMobileOpen(false);
                setPlansOpen(true);
              }}
            />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-[#0d0d11]/95 backdrop-blur border-b border-[#22222a]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#9366ff] to-[#6d28d9] flex items-center justify-center text-[11px] font-bold text-white">
              SV
            </div>
            <span className="text-xs font-semibold tracking-[0.12em]">
              STORY VERSE
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-[#a1a1aa] hover:text-white hover:bg-[#1c1c23] cursor-pointer"
            aria-label="Open navigation"
          >
            <IconMenu className="w-5 h-5" />
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-10 pt-7 lg:pt-8 pb-6 flex flex-col">
          <div className="flex-1">
            <Outlet />
          </div>

          <footer className="mt-10 pt-5 border-t border-[#22222a] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11.5px] text-[#71717a]">
            <span>Made for stories that deserve to be seen.</span>
            <span className="tracking-[0.12em] uppercase text-[10.5px]">
              STORY VERSE · WORKSPACE
            </span>
          </footer>
        </main>
      </div>

      {/* Global Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-[#3a3a46] bg-[#191922] shadow-2xl shadow-black/50 text-sm text-[#f4f4f6]">
            <IconCheckCircle
              className={`w-4 h-4 shrink-0 ${
                toast.tone === "success" ? "text-[#34d399]" : "text-[#9366ff]"
              }`}
            />
            <span className="flex-1">{toast.text}</span>
            <button
              type="button"
              onClick={dismissToast}
              className="text-[#71717a] hover:text-white cursor-pointer"
              aria-label="Dismiss notification"
            >
              <IconX className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Plans Modal */}
      <Modal
        open={plansOpen}
        onClose={() => setPlansOpen(false)}
        eyebrow="WORKSPACE BILLING"
        title="Create without limits"
        subtitle="Scale from solo short stories to multi-episode studio production."
        maxWidthClass="max-w-2xl"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sv-card-inner p-5 flex flex-col">
            <div className="sv-eyebrow">Current plan</div>
            <h3 className="font-editorial text-2xl mt-1">Free workspace</h3>
            <div className="text-2xl font-semibold mt-3">
              $0 <span className="text-xs font-normal text-[#71717a]">/ month</span>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-[#a1a1aa] flex-1">
              <li className="flex items-center gap-2">
                <IconCheck className="w-4 h-4 text-[#34d399]" /> Up to 4 active projects
              </li>
              <li className="flex items-center gap-2">
                <IconCheck className="w-4 h-4 text-[#34d399]" /> Script Studio & PDF/TXT/DOCX export
              </li>
              <li className="flex items-center gap-2">
                <IconCheck className="w-4 h-4 text-[#34d399]" /> 720p/1080p storyboard drafts
              </li>
            </ul>
            <button
              type="button"
              disabled
              className="mt-5 w-full py-2.5 rounded-lg border border-[#2a2a33] text-xs font-medium text-[#71717a]"
            >
              Active plan
            </button>
          </div>

          <div className="rounded-xl border border-[#7c3aed]/70 bg-gradient-to-b from-[#231938] to-[#14141b] p-5 flex flex-col">
            <div className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#c4b5fd]">
              Recommended
            </div>
            <h3 className="font-editorial text-2xl mt-1">Creator Studio</h3>
            <div className="text-2xl font-semibold mt-3">
              $24 <span className="text-xs font-normal text-[#a1a1aa]">/ month</span>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-[#d4d4dc] flex-1">
              <li className="flex items-center gap-2">
                <IconCheck className="w-4 h-4 text-[#9366ff]" /> Unlimited episodes & longer renders
              </li>
              <li className="flex items-center gap-2">
                <IconCheck className="w-4 h-4 text-[#9366ff]" /> Priority AI voice & lip-sync queue
              </li>
              <li className="flex items-center gap-2">
                <IconCheck className="w-4 h-4 text-[#9366ff]" /> Direct YouTube, IG & FB scheduling
              </li>
            </ul>
            <button
              type="button"
              onClick={() => {
                setPlansOpen(false);
                notify("Creator Studio preview enabled (no charge in demo)");
              }}
              className="sv-btn-primary mt-5 w-full"
            >
              Start free trial
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  right?: ReactNode;
}) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <p className="sv-eyebrow mb-1.5">{eyebrow}</p>
        <h1 className="font-editorial text-[2rem] sm:text-[2.35rem] leading-[1.12] font-medium tracking-[-0.015em] text-white">
          {title}
        </h1>
        <p className="text-[14px] text-[#a1a1aa] mt-1.5 max-w-2xl">{subtitle}</p>
      </div>
      {right && <div className="flex items-center gap-2.5 shrink-0">{right}</div>}
    </header>
  );
}

import { useEffect, type ReactNode } from "react";
import { IconX } from "~/components/icons";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  children,
  maxWidthClass = "max-w-xl",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`sv-card w-full ${maxWidthClass} max-h-[88vh] overflow-y-auto shadow-2xl shadow-black/60`}
      >
        <div className="flex items-start justify-between gap-4 p-6 pb-4 border-b border-[#2a2a33]">
          <div>
            {eyebrow && <p className="sv-eyebrow mb-1">{eyebrow}</p>}
            <h2 className="font-editorial text-2xl font-medium text-[#f4f4f6]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-sm text-[#a1a1aa] mt-1">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#a1a1aa] hover:text-white hover:bg-[#23232c] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <IconX className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

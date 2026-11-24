"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { X } from "@/components/ui/icons";

const ActivitySheetCloseContext = createContext<(() => void) | null>(null);

export function useActivitySheetClose() {
  return useContext(ActivitySheetCloseContext);
}

export function ActivityEntryPanel({
  title,
  description,
  buttonLabel,
  children,
}: {
  title: string;
  description: string;
  buttonLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [close, open]);

  return (
    <ActivitySheetCloseContext.Provider value={close}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#003373] px-5 text-sm font-semibold text-white shadow-[0_5px_14px_rgba(0,51,115,0.17)] transition hover:bg-[#0A4A9E] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#003373]/20"
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none">
          <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        {buttonLabel}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-end bg-[#172033]/40 p-3 backdrop-blur-[2px] sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-sheet-title"
            aria-describedby="activity-sheet-description"
            className="flex max-h-[calc(100dvh-24px)] w-full max-w-[590px] flex-col overflow-hidden rounded-[26px] border border-[#e6e8ec] bg-white shadow-[0_24px_72px_rgba(18,32,56,0.18)] sm:max-h-[calc(100dvh-40px)]"
            style={{ animation: "activity-sheet-in 220ms cubic-bezier(.2,.8,.2,1) both" }}
          >
            <header className="flex shrink-0 items-start justify-between gap-5 border-b border-[#e7eaf0] bg-white px-5 py-4 sm:px-6">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#003373]">
                  Registro de actividad
                </p>
                <h2
                  id="activity-sheet-title"
                  className="mt-1 text-xl font-semibold tracking-[-0.03em] text-[#172033]"
                >
                  {title}
                </h2>
                <p id="activity-sheet-description" className="mt-1 text-sm leading-5 text-[#6c7774]">
                  {description}
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Cerrar formulario"
                onClick={close}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e4e8ee] bg-white text-[#5e6676] transition hover:bg-[#f3f6fb] hover:text-[#172033] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003373]/30"
              >
                <X size={17} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {children}
            </div>
          </section>
          <style>{`
            @keyframes activity-sheet-in {
              from { opacity: 0; transform: translateX(24px); }
              to { opacity: 1; transform: translateX(0); }
            }
            @media (prefers-reduced-motion: reduce) {
              [role="dialog"] { animation: none !important; }
            }
          `}</style>
        </div>
      )}
    </ActivitySheetCloseContext.Provider>
  );
}

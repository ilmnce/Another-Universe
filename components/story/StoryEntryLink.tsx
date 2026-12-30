"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { BookOpen } from "lucide-react";

/**
 * Titik masuk Story Mode selalu minta konfirmasi dulu:
 * yakin ingin memasuki Story Mode, masuk atau batal.
 */
export function StoryEntryLink({
  href,
  personaName,
  className,
  children,
}: {
  href: string;
  personaName?: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open
        ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi masuk Story Mode"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="au-glass au-depth au-enter w-[min(92vw,24rem)] px-6 py-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/25 bg-white/5 text-zinc-100">
              <BookOpen className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-zinc-50">
              Masuk Story Mode?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Yakin ingin memasuki Story Mode
              {personaName ? ` bersama ${personaName}` : ""}? Kamu akan hadir
              langsung di dunianya, bukan lewat chat.
            </p>
            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex-1 rounded-[10px] border border-white/20 bg-white/5 px-4 py-3 text-sm font-semibold text-zinc-100 transition hover:border-white/45 hover:bg-white/10"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => router.push(href)}
                className="au-btn-3d flex-1 rounded-[10px] px-4 py-3 text-sm font-bold"
              >
                Masuk
              </button>
            </div>
          </div>
        </div>,
            document.body
          )
        : null}
    </>
  );
}

"use client";

import { ArrowLeft, Menu, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { formatMoodLabel } from "@/lib/mood";
import { StoryEntryLink } from "@/components/story/StoryEntryLink";

interface RelationshipBadge {
  closeness: number | null;
  mood: string;
  moodLabel?: string;
  relationshipLabel?: string;
  unknowable?: boolean;
}

interface ChatHeaderProps {
  personaName?: string;
  personaSlug?: string;
  personaAvatarUrl?: string | null;
  relationship?: RelationshipBadge | null;
  /** Label status dinamis, contoh Online atau Terakhir online 12.30 */
  presenceLabel?: string | null;
  presenceOnline?: boolean;
  typing?: boolean;
  onReset?: () => void;
  onOpenSessions: () => void;
  onOpenInspector: () => void;
}

export function ChatHeader({
  personaName = "Laura",
  personaSlug = "laura",
  personaAvatarUrl = null,
  relationship,
  presenceLabel,
  presenceOnline = true,
  typing = false,
  onReset,
  onOpenSessions,
  onOpenInspector,
}: ChatHeaderProps) {
  const isLily =
    personaSlug.startsWith("lily") ||
    personaSlug.startsWith("lumi") ||
    personaName.startsWith("Lily") ||
    personaName.startsWith("Lumi");
  return (
    <header className={`relative z-30 flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-black/55 px-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:px-4 ${isLily ? "au-lily-header" : ""}`}>
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenSessions}
          className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Buka daftar sesi"
          >
          <Menu className="h-5 w-5" />
        </button>

        <Link
          href="/"
          className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 transition hover:-translate-x-0.5 hover:bg-white/10 hover:text-white"
          aria-label="Kembali ke daftar chat"
          title="Kembali ke Chats"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>

        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative h-10 w-10 shrink-0 sm:h-11 sm:w-11">
            {personaAvatarUrl || personaSlug === "laura" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={personaAvatarUrl || "/laura-avatar.jpg"}
                alt={personaName}
                decoding="async"
                className="h-10 w-10 rounded-full object-cover sm:h-11 sm:w-11 grayscale ring-2 ring-white/35 shadow-[0_0_18px_rgba(255,255,255,0.2)]"
              />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/5 text-sm font-bold text-zinc-100 sm:h-11 sm:w-11">
                {personaName.charAt(0).toUpperCase()}
              </span>
            )}
            <span
              className={`absolute right-0 bottom-0 h-3 w-3 rounded-full ring-2 ring-zinc-950 ${
                presenceOnline ? "au-pulse-dot bg-zinc-50" : "bg-zinc-600"
              }`}
              aria-label={presenceOnline ? "Online" : "Offline"}
            />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2">
              <h1
                className={`shrink-0 text-[15px] font-bold tracking-tight text-zinc-50 ${isLily ? "lily-glitch" : ""}`}
                data-text={isLily ? personaName : undefined}
              >
                {personaName}
              </h1>
              {relationship && (
      <span className="hidden truncate rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 px-2 py-0.5 text-[10px] font-medium text-zinc-200 min-[480px]:inline-flex">
{`${relationship.unknowable ? "Relationship ???" : relationship.relationshipLabel ?? `${relationship.closeness}/100`} · ${relationship.moodLabel ?? formatMoodLabel(relationship.mood)}`}
      </span>
    )}
            </div>
            <p className="truncate text-[11px] text-zinc-400">
              {typing ? "Sedang mengetik..." : presenceLabel || "Online"}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <nav
          aria-label={`Mode ${personaName}`}
          className="flex shrink-0 items-center rounded-full border border-white/15 bg-white/[0.04] p-0.5 backdrop-blur-md"
        >
          <span className="rounded-full bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-950">
            Chat
          </span>
          <StoryEntryLink
            href={`/story/${personaSlug}`}
            personaName={personaName}
            className="rounded-full px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:text-white"
          >
            Story
          </StoryEntryLink>
        </nav>
        {onReset && (
      <button
        type="button"
        onClick={onReset}
        className="flex h-10 min-w-10 items-center justify-center gap-1.5 sm:h-9 rounded-full border border-white/15 bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-300 backdrop-blur-md transition hover:border-white/40 hover:bg-white/10 hover:text-white sm:px-3"
        >
        <RotateCcw className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Reset chat</span>
      </button>
    )}

        <button
          type="button"
          onClick={onOpenInspector}
          className="flex h-10 min-w-10 items-center justify-center gap-1.5 sm:h-9 rounded-full border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-zinc-300 backdrop-blur-md transition hover:border-white/40 hover:bg-white/10 hover:text-white xl:hidden"
          >
          <Sparkles className="h-3.5 w-3.5 text-zinc-300" />
          <span className="hidden min-[480px]:inline">Info</span>
        </button>
      </div>
    </header>
  );
}

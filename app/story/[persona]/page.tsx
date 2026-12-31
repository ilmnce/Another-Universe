"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bot } from "lucide-react";
import { StoryMode } from "@/components/story/StoryMode";
import { slugifyPersona } from "@/lib/ai-friends";

/** Story Mode per persona di /story/<nama-ai>, contoh /story/laura. */
function StoryPersonaInner({
  params,
}: {
  params: Promise<{ persona: string }>;
}) {
  const { persona } = use(params);
  const slug = slugifyPersona(decodeURIComponent(persona));
  const [character, setCharacter] = useState<
    { fullName: string; avatarUrl?: string | null } | null | undefined
  >(
    slug === "laura"
      ? { fullName: "Laura", avatarUrl: "/laura-avatar.jpg" }
      : undefined
  );

  useEffect(() => {
    if (slug === "laura") return;
    fetch(`/api/characters?slug=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCharacter(d?.character ?? null))
      .catch(() => setCharacter(null));
  }, [slug]);

  if (character === undefined) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="au-mono-label au-loading-negative animate-pulse text-[11px]">
          Another Universe
        </p>
      </main>
    );
  }
  if (character) {
    return (
      <StoryMode
        personaSlug={slug}
        personaName={character.fullName.split(" ")[0]}
        personaAvatarUrl={character.avatarUrl ?? null}
      />
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-10 text-center">
      <div className="au-glass au-depth au-enter flex w-full flex-col items-center px-6 py-8">
        <span className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-white/30 bg-white/5 text-zinc-300">
          <Bot className="h-7 w-7" />
        </span>
        <p className="au-mono-label mt-5 text-[10px] text-zinc-500">
          Persona tidak ditemukan
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-50">
          Tidak ada di semesta ini
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Story Mode untuk &quot;{slug}&quot; belum ada. Laura bisa ditemui di
          Story Mode sekarang.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/story/laura"
            className="au-btn-3d inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold"
          >
            Story Laura
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-[10px] border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-semibold text-zinc-100 backdrop-blur-md transition hover:border-white/45 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Chats
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function StoryPersonaPage({
  params,
}: {
  params: Promise<{ persona: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center">
          <p className="au-mono-label au-loading-negative animate-pulse text-[11px]">
            Another Universe
          </p>
        </main>
      }
    >
      <StoryPersonaInner params={params} />
    </Suspense>
  );
}

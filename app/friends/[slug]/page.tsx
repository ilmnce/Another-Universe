"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Lock, MapPin, MessageCircle } from "lucide-react";
import { slugifyPersona } from "@/lib/ai-friends";
import { usePresence } from "@/components/app/usePresence";
import { StoryEntryLink } from "@/components/story/StoryEntryLink";

interface Character {
  id: string;
  fullName: string;
  physicalDescription: string;
  personality: string;
  mentalState: string;
  relationship: string;
  nationality: string;
  otherDescription?: string;
  chatUnlocked: boolean;
}

interface World {
  location: string | null;
  known: boolean;
}

function Field({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div>
      <p className="au-mono-label text-[10px] text-zinc-500">{label}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">{value}</p>
    </div>
  );
}

function CharacterProfileInner({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: rawSlug } = use(params);
  const slug = slugifyPersona(decodeURIComponent(rawSlug));
  const [character, setCharacter] = useState<Character | null | undefined>(
    undefined
  );
  const [world, setWorld] = useState<World | null>(null);
  const { presence } = usePresence();

  useEffect(() => {
    fetch(`/api/characters?slug=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setCharacter(d?.character ?? null);
        setWorld(d?.world ?? null);
      })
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

  if (!character) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-10 text-center">
        <div className="au-glass au-depth au-enter flex w-full flex-col items-center px-6 py-8">
          <h1 className="text-2xl font-bold text-zinc-50">
            Tidak ada di semesta ini
          </h1>
          <Link
            href="/friends"
            className="au-btn-3d mt-6 inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke Teman AI
          </Link>
        </div>
      </main>
    );
  }

  const isLaura = character.id === "laura";
  const statusLabel = character.chatUnlocked
    ? `${isLaura ? presence?.label ?? "Online" : "Online"}${
        world?.known && world.location ? ` · ${world.location}` : ""
      }`
    : "Chat terkunci · Story Mode dulu";

  return (
    <main className="relative z-10 mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pt-6 pb-28">
      <Link
        href="/friends"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Teman AI
      </Link>

      <section className="au-glass au-depth au-enter flex flex-col items-center px-6 py-8 text-center">
        {isLaura ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/laura-avatar.jpg"
            alt={character.fullName}
            className="h-24 w-24 rounded-full object-cover grayscale ring-2 ring-white/35 shadow-[0_0_28px_rgba(255,255,255,0.18)]"
          />
        ) : (
          <span className="flex h-24 w-24 items-center justify-center rounded-full border border-white/25 bg-white/5 text-3xl font-bold text-zinc-100">
            {character.fullName.charAt(0).toUpperCase()}
          </span>
        )}
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-zinc-50">
          {character.fullName}
        </h1>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
          {character.chatUnlocked ? (
            <MapPin className="h-3.5 w-3.5" />
          ) : (
            <Lock className="h-3.5 w-3.5" />
          )}
          {statusLabel}
        </p>

        <div className="mt-6 flex w-full flex-wrap justify-center gap-2.5">
          {character.chatUnlocked ? (
            <Link
              href={`/chat/${character.id}`}
              className="au-btn-3d inline-flex items-center gap-2 rounded-[10px] px-5 py-3 text-sm font-bold"
            >
              <MessageCircle className="h-4 w-4" /> Message
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-500"
            >
              <Lock className="h-4 w-4" /> Message terkunci
            </span>
          )}
          <StoryEntryLink
            href={`/story/${character.id}`}
            personaName={character.fullName.split(" ")[0]}
            className="inline-flex items-center gap-2 rounded-[10px] border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-100 backdrop-blur-md transition hover:border-white/45 hover:bg-white/10"
          >
            <BookOpen className="h-4 w-4" /> Story
          </StoryEntryLink>
        </div>
      </section>

      <section className="au-glass au-enter au-enter-1 mt-4 flex flex-col gap-5 px-6 py-6">
        <Field label="Deskripsi fisik" value={character.physicalDescription} />
        <Field label="Personalitas" value={character.personality} />
        <Field label="Mental state saat ini" value={character.mentalState} />
        <Field label="Hubungan denganmu" value={character.relationship} />
        <Field label="Nasionalitas" value={character.nationality} />
        <Field label="Deskripsi lain" value={character.otherDescription} />
        {!character.physicalDescription &&
        !character.mentalState &&
        !character.relationship &&
        !character.nationality &&
        !character.otherDescription ? (
          <p className="text-sm leading-relaxed text-zinc-400">
            Teman AI pertama di Another Universe. Kenali dia lewat chat dan
            Story Mode.
          </p>
        ) : null}
      </section>
    </main>
  );
}

export default function CharacterProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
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
      <CharacterProfileInner params={params} />
    </Suspense>
  );
}

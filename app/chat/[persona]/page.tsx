"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Bot, Lock, UserRoundPlus } from "lucide-react";
import { PersonaChat } from "@/components/chat/PersonaChat";
import { StoryEntryLink } from "@/components/story/StoryEntryLink";
import { FriendAvatar } from "@/components/app/ui";
import {
  loadDraftFriends,
  slugifyPersona,
  type AiFriend,
} from "@/lib/ai-friends";

/**
 * Chat per persona AI di /chat/<nama-ai>, contoh /chat/laura.
 * Laura tersambung penuh ke backend. Draft teman AI lokal tampil
 * sebagai keadaan belum terhubung, nama lain tidak ditemukan.
 */
function PersonaChatInner({
  params,
}: {
  params: Promise<{ persona: string }>;
}) {
  const { persona } = use(params);
  const slug = slugifyPersona(decodeURIComponent(persona));
  const [draft, setDraft] = useState<AiFriend | null | undefined>(undefined);
  const [character, setCharacter] = useState<
    { fullName: string; chatUnlocked: boolean; avatarUrl?: string | null } | null | undefined
  >(slug === "laura" ? { fullName: "Laura", chatUnlocked: true, avatarUrl: "/laura-avatar.jpg" } : undefined);

  useEffect(() => {
    if (slug === "laura") return;
    fetch(`/api/characters?slug=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCharacter(d?.character ?? null))
      .catch(() => setCharacter(null));
  }, [slug]);

  useEffect(() => {
    if (slug === "laura") return;
    const found = loadDraftFriends().find(
      (friend) =>
        friend.chatHref === `/chat/${slug}` ||
        slugifyPersona(friend.name) === slug
    );
    setDraft(found ?? null);
  }, [slug]);

  if (character?.chatUnlocked) {
    return (
      <PersonaChat
        personaSlug={slug}
        personaName={character.fullName.split(" ")[0]}
        personaAvatarUrl={character.avatarUrl ?? null}
      />
    );
  }

  if (character && !character.chatUnlocked) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-10 text-center">
        <div className="au-glass au-depth au-enter flex w-full flex-col items-center px-6 py-8">
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-white/5 text-zinc-100">
            <Lock className="h-7 w-7" />
          </span>
          <p className="au-mono-label mt-5 text-[10px] text-zinc-500">
            Chat terkunci
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-50">
            {character.fullName}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Kenalan dulu lewat Story Mode. Setelah satu event story selesai,
            chat dengan {character.fullName.split(" ")[0]} terbuka dan
            berlanjut dari konteks story itu.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <StoryEntryLink
              href={`/story/${slug}`}
              personaName={character.fullName.split(" ")[0]}
              className="au-btn-3d inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold"
            >
              <BookOpen className="h-4 w-4" />
              Masuk Story Mode
            </StoryEntryLink>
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

  if (draft === undefined || character === undefined) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="au-mono-label au-loading-negative animate-pulse text-[11px]">
          Another Universe
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-10 text-center">
      <div className="au-glass au-depth au-enter flex w-full flex-col items-center px-6 py-8">
        {draft ? (
          <FriendAvatar friend={draft} size="lg" />
        ) : (
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-white/30 bg-white/5 text-zinc-300">
            <Bot className="h-7 w-7" />
          </span>
        )}
        <p className="au-mono-label mt-5 text-[10px] text-zinc-500">
          {draft ? "Draft lokal · Belum terhubung" : "Persona tidak ditemukan"}
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-50">
          {draft ? draft.name : "Tidak ada di semesta ini"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          {draft
            ? `${draft.name} masih draft di perangkat ini dan belum tersambung ke backend, jadi belum bisa dichat. Cara menyambungkannya menyusul.`
            : `Tidak ada teman AI bernama "${slug}" di Another Universe. Periksa lagi namanya, atau tambah teman AI baru.`}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            className="au-btn-3d inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Chats
          </Link>
          <Link
            href={draft ? "/friends" : "/add"}
            className="inline-flex items-center gap-2 rounded-[10px] border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-semibold text-zinc-100 backdrop-blur-md transition hover:border-white/45 hover:bg-white/10"
          >
            <UserRoundPlus className="h-4 w-4" />
            {draft ? "Lihat Teman AI" : "Tambah Teman AI"}
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function PersonaChatPage({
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
      <PersonaChatInner params={params} />
    </Suspense>
  );
}

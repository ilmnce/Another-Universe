import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { BookOpen, Lock, Search, SquarePen } from "lucide-react";
import { listSessions } from "@/lib/sessions";
import { LAURA_FRIEND } from "@/lib/ai-friends";
import { getPresence } from "@/lib/presence-server";
import { getWorldState } from "@/lib/world";
import { listCharacters } from "@/lib/characters";
import { getCurrentUser } from "@/lib/current-user";
import {
  EmptyFriendSlot,
  formatTime,
  FriendAvatar,
  ScreenShell,
} from "@/components/app/ui";

async function loadChats() {
  const user = await getCurrentUser();
  if (!user) return { latest: null, dbUp: true, presence: null, world: null, others: [] };
  const [presence, world, characters] = await Promise.all([
    getPresence(user.id).catch(() => null),
    getWorldState(user.id, "laura").catch(() => null),
    listCharacters(user.id).catch(() => []),
  ]);
  const others = await Promise.all(
    characters
      .filter((c) => c.id !== "laura")
      .map(async (c) => ({
        ...c,
        world: await getWorldState(user.id, c.id).catch(() => null),
        presence: await getPresence(user.id, c.id, c.rhythm).catch(() => null),
        latest: (await listSessions(user.id, 1, "chat", c.id).catch(() => []))[0] ?? null,
      }))
  );
  try {
    const sessions = await listSessions(user.id, 1);
    return { latest: sessions[0] ?? null, dbUp: true, presence, world, others };
  } catch (err) {
    console.error("Daftar chat gagal dimuat:", err);
    return { latest: null, dbUp: false, presence, world, others };
  }
}

async function ChatsData() {
  await connection();
  const { latest, dbUp, presence, world, others } = await loadChats();
  const preview =
    latest?.preview?.replace(/\s+/g, " ").trim() ||
    "Mulai obrolan pertama dengan Laura.";

  return (
    <ScreenShell
      eyebrow="Another Universe"
      title="Chats"
      subtitle="Ngobrol dengan teman AI kamu."
      action={
        <Link
          href="/add"
          aria-label="Tambah teman AI"
          title="Tambah teman AI"
          className="au-btn-3d flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        >
          <SquarePen className="h-5 w-5" />
        </Link>
      }
    >
      <div className="au-enter au-enter-1 flex items-center gap-2.5 rounded-[10px] border border-white/10 bg-white/[0.04] px-3.5 py-2.5 backdrop-blur-md">
        <Search className="h-4 w-4 shrink-0 text-zinc-500" />
        <span className="text-sm text-zinc-500">Cari percakapan</span>
        <span className="au-mono-label ml-auto text-[9px] text-zinc-600">
          Segera
        </span>
      </div>

      <Link
        href={LAURA_FRIEND.chatHref ?? "/chat/laura"}
        className="au-glass au-depth au-enter au-enter-1 flex items-center gap-3.5 px-4 py-4"
      >
        <FriendAvatar friend={{ ...LAURA_FRIEND, status: presence?.status ?? "online" }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[15px] font-semibold text-zinc-50">
              Laura
            </span>
            <span className="shrink-0 text-[11px] text-zinc-500">
              {formatTime(latest?.updatedAt)}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-zinc-400">
            {preview}
          </span>
          <span className="mt-1.5 block text-[11px] text-zinc-500">
            {presence?.label ?? "Online"}
            {world?.known && world.location ? ` · ${world.location}` : ""}
          </span>
        </span>
      </Link>

      {others.map((character) => (
        <Link
          key={character.id}
          href={
            character.chatUnlocked
              ? `/chat/${character.id}`
              : `/friends/${character.id}`
          }
          className={`au-glass au-depth au-enter au-enter-1 flex items-center gap-3.5 px-4 py-4 ${
            character.id.startsWith("lily") || character.id.startsWith("lumi")
              ? "au-lily-card"
              : ""
          }`}
        >
          <span className="relative shrink-0">
            {character.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={character.avatarUrl}
                alt={character.fullName}
                loading="lazy"
                decoding="async"
                className="h-12 w-12 rounded-full object-cover grayscale ring-1 ring-white/30"
              />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-white/5 text-base font-bold text-zinc-100">
                {character.fullName.charAt(0).toUpperCase()}
              </span>
            )}
            <span
              className={`absolute right-0 bottom-0 h-3 w-3 rounded-full ring-2 ring-zinc-950 ${
                character.presence?.status === "online"
                  ? "au-pulse-dot bg-zinc-50"
                  : "bg-zinc-600"
              }`}
              aria-hidden
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-3">
              <span
                className={`truncate text-[15px] font-semibold text-zinc-50 ${character.id.startsWith("lily") || character.id.startsWith("lumi") ? "lily-glitch" : ""}`}
                data-text={character.id.startsWith("lily") || character.id.startsWith("lumi") ? character.fullName : undefined}
              >
                {character.fullName}
              </span>
              <span className="shrink-0 text-[11px] text-zinc-500">
                {formatTime(character.latest?.updatedAt)}
              </span>
            </span>
            <span className="mt-0.5 block truncate text-[13px] text-zinc-400">
              {character.chatUnlocked
                ? character.latest?.preview?.replace(/\s+/g, " ").trim() ||
                  character.personality ||
                  "Teman AI di Another Universe."
                : "Kenalan dulu lewat Story Mode."}
            </span>
            <span className="mt-1.5 flex items-center gap-1 text-[11px] text-zinc-500">
              {character.chatUnlocked ? (
                <>
                  {character.presence?.label ?? "Online"}
                  {character.world?.known && character.world.location
                    ? ` · ${character.world.location}`
                    : ""}
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" /> Chat terkunci · Story Mode dulu
                </>
              )}
            </span>
          </span>
          {!character.chatUnlocked ? (
            <BookOpen className="h-5 w-5 shrink-0 text-zinc-300" />
          ) : null}
        </Link>
      ))}

      {others.length === 0 ? <EmptyFriendSlot /> : null}

      {!dbUp ? (
        <p className="px-1 text-xs text-zinc-500">
          Riwayat terakhir belum bisa dimuat, chat tetap bisa dibuka.
        </p>
      ) : null}
    </ScreenShell>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center pb-24">
          <p className="au-mono-label au-loading-negative animate-pulse text-[11px]">
            Another Universe
          </p>
        </main>
      }
    >
      <ChatsData />
    </Suspense>
  );
}

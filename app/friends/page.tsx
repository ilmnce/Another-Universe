"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Lock, MessageCircle, Trash2, UserRoundPlus } from "lucide-react";
import {
  friendChatHref,
  LAURA_FRIEND,
  loadDraftFriends,
  saveDraftFriends,
  slugifyPersona,
  type AiFriend,
} from "@/lib/ai-friends";
import { EmptyFriendSlot, FriendAvatar, ScreenShell } from "@/components/app/ui";
import { usePresence } from "@/components/app/usePresence";

function FriendRow({
  friend,
  presenceLabel,
  onDelete,
}: {
  friend: AiFriend;
  presenceLabel?: string | null;
  onDelete?: () => void;
}) {
  const body = (
    <>
      <FriendAvatar friend={friend} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-zinc-50">
          {friend.name}
        </span>
        <span className="block truncate text-xs text-zinc-500">
          {friend.username}
        </span>
        <span className="mt-1 block truncate text-[13px] text-zinc-400">
          {friend.description || "Belum ada deskripsi."}
        </span>
        <span className="mt-1.5 block text-[11px] text-zinc-500">
          {friend.id === "laura"
            ? presenceLabel ?? "Online"
            : friend.status === "online"
              ? "Online"
              : "Draft lokal · Belum terhubung"}
        </span>
      </span>
      <MessageCircle className="h-5 w-5 shrink-0 text-zinc-300" />
    </>
  );

  return (
    <div className="au-glass au-depth au-enter au-enter-1 flex items-center gap-2 px-4 py-4">
      <Link
        href={friend.id === "laura" ? "/friends/laura" : friendChatHref(friend)}
        className="flex min-w-0 flex-1 items-center gap-3.5"
      >
        {body}
      </Link>
      {onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Hapus draft ${friend.name}`}
          title="Hapus draft"
          className="shrink-0 rounded-lg p-2 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-100"
        >
          <Trash2 className="h-4.5 w-4.5" />
        </button>
      ) : null}
    </div>
  );
}

interface CharacterRow {
  id: string;
  fullName: string;
  personality: string;
  chatUnlocked: boolean;
  avatarUrl?: string | null;
  rhythm?: { label: string };
  presence?: { status: string; label: string };
  world?: { location: string | null; known: boolean };
}

export default function FriendsPage() {
  const [drafts, setDrafts] = useState<AiFriend[]>([]);
  const [characters, setCharacters] = useState<CharacterRow[]>([]);
  const { presence } = usePresence();

  useEffect(() => {
    const localDrafts = loadDraftFriends();
    setDrafts(localDrafts);
    fetch("/api/characters")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.characters)) {
          const rows = d.characters.filter(
            (c: CharacterRow) => c.id !== "laura"
          );
          setCharacters(rows);
          // Draft lokal lama yang sudah jadi karakter database tidak
          // boleh tampil lagi sebagai entri kedua, misalnya draft
          // Lily lama di samping Lily Rosvellvet dan Lumi Rosvellvet.
          const taken = new Set<string>();
          for (const c of rows as CharacterRow[]) {
            taken.add(c.id);
            taken.add(slugifyPersona(c.fullName));
            taken.add(slugifyPersona(c.fullName.split(" ")[0]));
          }
          const cleaned = localDrafts.filter((draft) => {
            const slug = slugifyPersona(draft.name);
            const hrefSlug = draft.chatHref?.replace(/^\/chat\//, "") ?? "";
            if (slug === "lily-experimental" || hrefSlug.startsWith("lily-experimental")) {
              return false;
            }
            return !taken.has(slug) && !taken.has(hrefSlug);
          });
          if (cleaned.length !== localDrafts.length) {
            setDrafts(cleaned);
            saveDraftFriends(cleaned);
          }
        }
      })
      .catch(() => null);
  }, []);

  function deleteDraft(id: string) {
    const next = drafts.filter((friend) => friend.id !== id);
    setDrafts(next);
    saveDraftFriends(next);
  }

  return (
    <ScreenShell
      eyebrow="Another Universe"
      title="Teman AI"
      subtitle="AI yang tinggal di semesta kamu."
      action={
        <Link
          href="/add"
          aria-label="Tambah teman AI"
          title="Tambah teman AI"
          className="au-btn-3d flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        >
          <UserRoundPlus className="h-5 w-5" />
        </Link>
      }
    >
      <FriendRow friend={{ ...LAURA_FRIEND, status: presence?.status ?? "online" }} presenceLabel={presence?.label} />
      {characters.map((character) => (
        <div
          key={character.id}
          className={`au-glass au-depth au-enter au-enter-1 flex items-center gap-2 px-4 py-4 ${
            character.id.startsWith("lily") || character.id.startsWith("lumi")
              ? "au-lily-card"
              : ""
          }`}
        >
          <Link
            href={`/friends/${character.id}`}
            className="flex min-w-0 flex-1 items-center gap-3.5"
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
              <span
                className={`block truncate text-[15px] font-semibold text-zinc-50 ${character.id.startsWith("lily") || character.id.startsWith("lumi") ? "lily-glitch" : ""}`}
                data-text={character.id.startsWith("lily") || character.id.startsWith("lumi") ? character.fullName : undefined}
              >
                {character.fullName}
              </span>
              <span className="mt-1 block truncate text-[13px] text-zinc-400">
                {character.personality || "Karakter baru di Another Universe."}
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
            {character.chatUnlocked ? (
              <MessageCircle className="h-5 w-5 shrink-0 text-zinc-300" />
            ) : (
              <BookOpen className="h-5 w-5 shrink-0 text-zinc-300" />
            )}
          </Link>
        </div>
      ))}
      {drafts.map((friend) => (
        <FriendRow
          key={friend.id}
          friend={friend}
          onDelete={() => deleteDraft(friend.id)}
        />
      ))}
      {drafts.length === 0 && characters.length === 0 ? <EmptyFriendSlot /> : null}
    </ScreenShell>
  );
}

/**
 * Kerangka data teman AI Another Universe.
 *
 * Untuk sekarang baru Laura yang benar benar tersambung ke backend chat.
 * Teman AI lain masih draft lokal, cara menambahnya menyusul dari Ryel.
 * Bentuk datanya disiapkan supaya nanti tinggal disambung ke backend:
 * provider/model/persona sudah jadi field sendiri, bukan teks bebas.
 */

export type AiFriendStatus = "online" | "draft" | "offline";

export interface AiFriend {
  id: string;
  name: string;
  username: string;
  description: string;
  persona: string;
  provider: string;
  model: string;
  avatarUrl: string | null;
  status: AiFriendStatus;
  /** Route chat kalau sudah tersambung, null kalau masih kosongan. */
  chatHref: string | null;
  createdAt: string;
}

export const LAURA_FRIEND: AiFriend = {
  id: "laura",
  name: "Laura",
  username: "@laura",
  description: "Teman AI pertama di Another Universe.",
  persona: "Tsundere, perhatian, ingat obrolan lama.",
  provider: "Terhubung",
  model: "Aktif",
  avatarUrl: "/laura-avatar.jpg",
  status: "online",
  chatHref: "/chat/laura",
  createdAt: "2026-12-29T00:00:00.000Z",
};

export const AI_FRIEND_DRAFTS_KEY = "au-ai-friend-drafts-v1";
export const PROFILE_KEY = "au-profile-v1";

export interface ProfileDraft {
  name: string;
  username: string;
  status: string;
  bio: string;
}

export const DEFAULT_PROFILE: ProfileDraft = {
  name: "Ryel",
  username: "@ryel",
  status: "Di Another Universe",
  bio: "Membangun semesta sendiri, satu AI dalam satu waktu.",
};

export function loadDraftFriends(): AiFriend[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AI_FRIEND_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AiFriend[];
    if (!Array.isArray(parsed)) return [];
    // Draft lama persona eksperimental adalah Lily Rosvellvet,
    // bukan Lily kedua.
    return parsed.map((friend) =>
      ["lily experimental", "lumi rosvellvet"].includes(
        friend.name?.trim().toLowerCase() ?? ""
      )
        ? { ...friend, name: "Lily Rosvellvet" }
        : friend
    );
  } catch {
    return [];
  }
}

export function saveDraftFriends(friends: AiFriend[]) {
  window.localStorage.setItem(AI_FRIEND_DRAFTS_KEY, JSON.stringify(friends));
}

export function loadProfile(): ProfileDraft {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    return { ...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<ProfileDraft>) };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: ProfileDraft) {
  window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

/** Slug persona untuk path /chat/<slug>: huruf kecil, spasi jadi tanda hubung. */
export function slugifyPersona(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "ai"
  );
}

export function personaChatHref(name: string): string {
  return `/chat/${slugifyPersona(name)}`;
}

/** Href chat teman AI, draft lama yang chatHref-nya null tetap dapat path. */
export function friendChatHref(friend: Pick<AiFriend, "name" | "chatHref">): string {
  return friend.chatHref || personaChatHref(friend.name);
}

/**
 * Status kehadiran Laura: online/offline yang terasa hidup.
 *
 * Deterministik dari jam WIB + benih harian per blok waktu, jadi semua
 * perangkat melihat status yang sama tanpa perlu sinkronisasi. Siang dan
 * malam lebih sering online, tengah malam kebanyakan offline, dan ada
 * jeda offline acak berbobot di sela harinya seperti orang beneran.
 * Override dari server (balas sekarang / baru selesai membalas) menang
 * atas jadwal.
 */
import { formatTimeWib, getWibParts } from "@/lib/time";

export type PresenceStatus = "online" | "offline";

export interface Presence {
  status: PresenceStatus;
  /** "Online" atau "Terakhir online 12.30" */
  label: string;
  lastOnlineAt: string | null;
  nextChangeAt: string | null;
}

const BLOCK_MINUTES = 35;

function onlineProbability(hourWib: number): number {
  if (hourWib < 5) return 0.12;
  if (hourWib === 5) return 0.35;
  if (hourWib < 9) return 0.65;
  if (hourWib < 12) return 0.8;
  if (hourWib < 14) return 0.65;
  if (hourWib < 18) return 0.8;
  if (hourWib < 23) return 0.88;
  return 0.55;
}

/** Hash stabil 0..1 dari string, benih jadwal harian. */
function seededUnit(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 100000) / 100000;
}

function blockStart(date: Date): Date {
  const ms = BLOCK_MINUTES * 60_000;
  return new Date(Math.floor(date.getTime() / ms) * ms);
}

function scheduledOnline(date: Date): boolean {
  const { dateKey, hour } = getWibParts(date);
  const blockIndex = Math.floor(date.getTime() / (BLOCK_MINUTES * 60_000));
  return seededUnit(`laura:${dateKey}:${blockIndex}`) < onlineProbability(hour);
}

export function computePresence(
  now: Date = new Date(),
  opts: {
    forcedStatus?: PresenceStatus | null;
    forcedUntil?: string | Date | null;
    lastAssistantAt?: string | Date | null;
  } = {}
): Presence {
  const forcedUntil = opts.forcedUntil ? new Date(opts.forcedUntil) : null;
  const forcedActive =
    opts.forcedStatus && forcedUntil && forcedUntil.getTime() > now.getTime();

  const online = forcedActive
    ? opts.forcedStatus === "online"
    : scheduledOnline(now);

  // Kapan status berikutnya berubah menurut jadwal/override.
  let nextChangeAt: string | null = null;
  if (forcedActive && forcedUntil) {
    nextChangeAt = forcedUntil.toISOString();
  } else {
    let cursor = blockStart(now);
    for (let i = 0; i < 96; i++) {
      cursor = new Date(cursor.getTime() + BLOCK_MINUTES * 60_000);
      if (scheduledOnline(cursor) !== online) {
        nextChangeAt = cursor.toISOString();
        break;
      }
    }
  }

  let lastOnlineAt: string | null = null;
  if (!online) {
    let cursor = blockStart(now);
    for (let i = 0; i < 96; i++) {
      cursor = new Date(cursor.getTime() - BLOCK_MINUTES * 60_000);
      if (scheduledOnline(cursor)) {
        lastOnlineAt = new Date(
          cursor.getTime() + BLOCK_MINUTES * 60_000
        ).toISOString();
        break;
      }
    }
    const lastAssistant = opts.lastAssistantAt
      ? new Date(opts.lastAssistantAt)
      : null;
    if (
      lastAssistant &&
      lastAssistant.getTime() <= now.getTime() &&
      (!lastOnlineAt || lastAssistant.getTime() > new Date(lastOnlineAt).getTime())
    ) {
      lastOnlineAt = lastAssistant.toISOString();
    }
  }

  const label = online
    ? "Online"
    : lastOnlineAt
      ? `Terakhir online ${formatTimeWib(lastOnlineAt)}`
      : "Offline";

  return {
    status: online ? "online" : "offline",
    label,
    lastOnlineAt,
    nextChangeAt,
  };
}

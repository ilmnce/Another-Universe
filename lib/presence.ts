/**
 * Status kehadiran per persona: online/offline yang terasa hidup.
 *
 * Deterministik dari jam WIB + benih per blok waktu 35 menit dan per
 * persona, jadi semua perangkat melihat status yang sama tanpa
 * sinkronisasi. Peluang online berasal dari kurva ritme karakter
 * itu sendiri, Lily yang aktif malam tinggi peluangnya di malam hari
 * dan rendah di siang, Laura aktif siang sampai malam. Override dari
 * server (balas sekarang / baru selesai membalas) menang atas jadwal.
 */
import { formatLastOnline, getWibParts } from "@/lib/time";
import {
  LAURA_RHYTHM,
  onlineProbability,
  type PersonaRhythm,
} from "@/lib/rhythm";

export type PresenceStatus = "online" | "offline";

export interface Presence {
  status: PresenceStatus;
  /** "Online" atau "Terakhir online 12.30" */
  label: string;
  lastOnlineAt: string | null;
  nextChangeAt: string | null;
  /** Label ritme halus, contoh "Aktif malam hari, tidur siang". */
  rhythmLabel: string;
}

const BLOCK_MINUTES = 35;

/** Hash stabil 0..1 dari string, benih jadwal per persona per blok. */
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

function isWeekendWib(date: Date): boolean {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
  }).format(date);
  return weekday === "Sat" || weekday === "Sun";
}

interface ScheduleOpts {
  personaId: string;
  rhythm: PersonaRhythm;
  adjust: number;
}

function scheduledOnline(date: Date, opts: ScheduleOpts): boolean {
  const { dateKey, hour } = getWibParts(date);
  const blockIndex = Math.floor(date.getTime() / (BLOCK_MINUTES * 60_000));
  const probability = onlineProbability(opts.rhythm, hour, {
    weekend: isWeekendWib(date),
    adjust: opts.adjust,
  });
  return (
    seededUnit(`${opts.personaId}:${dateKey}:${blockIndex}`) < probability
  );
}

export function computePresence(
  now: Date = new Date(),
  opts: {
    personaId?: string;
    rhythm?: PersonaRhythm | null;
    /** Geseran peluang kecil dari median dan pola log, -0.1..0.1. */
    adjust?: number;
    forcedStatus?: PresenceStatus | null;
    forcedUntil?: string | Date | null;
    lastAssistantAt?: string | Date | null;
  } = {}
): Presence {
  const schedule: ScheduleOpts = {
    personaId: opts.personaId ?? "laura",
    rhythm: opts.rhythm ?? LAURA_RHYTHM,
    adjust: Math.min(0.1, Math.max(-0.1, opts.adjust ?? 0)),
  };
  const forcedUntil = opts.forcedUntil ? new Date(opts.forcedUntil) : null;
  const forcedActive =
    opts.forcedStatus && forcedUntil && forcedUntil.getTime() > now.getTime();

  const online = forcedActive
    ? opts.forcedStatus === "online"
    : scheduledOnline(now, schedule);

  let nextChangeAt: string | null = null;
  if (forcedActive && forcedUntil) {
    nextChangeAt = forcedUntil.toISOString();
  } else {
    let cursor = blockStart(now);
    for (let i = 0; i < 96; i++) {
      cursor = new Date(cursor.getTime() + BLOCK_MINUTES * 60_000);
      if (scheduledOnline(cursor, schedule) !== online) {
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
      if (scheduledOnline(cursor, schedule)) {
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
      ? formatLastOnline(lastOnlineAt, now)
      : "Offline";

  return {
    status: online ? "online" : "offline",
    label,
    lastOnlineAt,
    nextChangeAt,
    rhythmLabel: schedule.rhythm.label,
  };
}

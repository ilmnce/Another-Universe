/**
 * Helper waktu WIB (Asia/Jakarta) yang dipakai bersama.
 *
 * Sebelumnya logika ini tersebar dan diduplikasi di beberapa file
 * (lib/context.ts, route cron, app/page.tsx). File ini murni (pure):
 * tidak mengakses database atau jaringan, jadi aman diimpor dari
 * server maupun client dan gampang dites.
 */

export const WIB_TIME_ZONE = "Asia/Jakarta";

export type WibParts = {
  /** "2026-12-26" dalam kalender WIB */
  dateKey: string;
  /** Jam 0-23 dalam WIB */
  hour: number;
  /** Menit 0-59 dalam WIB */
  minute: number;
};

export function getWibParts(date: Date = new Date()): WibParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  // Intl bisa menghasilkan jam "24" untuk tengah malam di sebagian runtime.
  const hour = Number(map.hour) % 24;

  return {
    dateKey: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute: Number(map.minute),
  };
}

export function getWibHour(date: Date = new Date()): number {
  return getWibParts(date).hour;
}

/** Awal hari kalender WIB yang memuat `date`, sebagai instant UTC. */
export function startOfWibDay(date: Date = new Date()): Date {
  return new Date(`${getWibParts(date).dateKey}T00:00:00+07:00`);
}

/** Selisih jam dari `from` sampai `to` (boleh negatif kalau `from` di masa depan). */
export function hoursBetween(from: Date | string, to: Date = new Date()): number {
  return (to.getTime() - new Date(from).getTime()) / 3_600_000;
}

/** "07.05" dalam WIB, untuk timestamp kecil di bubble chat. */
export function formatTimeWib(iso?: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** Kunci tanggal kalender WIB ("2026-12-26") untuk pengelompokan hari. */
export function getWibDateKey(iso: string): string {
  return getWibParts(new Date(iso)).dateKey;
}

/** Label pemisah hari di riwayat chat: "Hari ini", "Kemarin", atau tanggal. */
export function formatDayDivider(iso: string, now: Date = new Date()): string {
  const targetKey = getWibDateKey(iso);
  const todayKey = getWibDateKey(now.toISOString());
  const yesterdayKey = getWibDateKey(
    new Date(now.getTime() - 86_400_000).toISOString()
  );

  if (targetKey === todayKey) return "Hari ini";
  if (targetKey === yesterdayKey) return "Kemarin";

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

/** Waktu sekarang lengkap dalam WIB, untuk konteks prompt Laura. */
export function formatNowWibLong(now: Date = new Date()): string {
  return now.toLocaleString("id-ID", {
    timeZone: WIB_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Label waktu daftar Chats, selalu Asia/Jakarta UTC+7. Hari ini
 * cukup jam, kemarin disebut kemarin, lebih lama tanggal. Ini
 * menghindari campur hari perangkat atau server UTC dengan jam
 * tampil WIB di sekitar tengah malam.
 */
export function formatChatListTime(
  iso: string | null | undefined,
  now: Date = new Date()
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const targetKey = getWibParts(date).dateKey;
  const todayKey = getWibParts(now).dateKey;
  const yesterdayKey = getWibParts(
    new Date(now.getTime() - 86_400_000)
  ).dateKey;
  if (targetKey === todayKey) return formatTimeWib(iso);
  if (targetKey === yesterdayKey) return `Kemarin ${formatTimeWib(iso)}`;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIME_ZONE,
    day: "numeric",
    month: "short",
  }).format(date);
}

/** Label terakhir online dengan konteks hari WIB bila bukan hari ini. */
export function formatLastOnline(
  iso: string,
  now: Date = new Date()
): string {
  const targetKey = getWibParts(new Date(iso)).dateKey;
  const todayKey = getWibParts(now).dateKey;
  const yesterdayKey = getWibParts(
    new Date(now.getTime() - 86_400_000)
  ).dateKey;
  if (targetKey === todayKey) return `Terakhir online ${formatTimeWib(iso)}`;
  if (targetKey === yesterdayKey)
    return `Terakhir online kemarin ${formatTimeWib(iso)}`;
  const date = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIME_ZONE,
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
  return `Terakhir online ${date} ${formatTimeWib(iso)}`;
}

/**
 * Kunci tanggal dari kolom date database. Kolom date tidak punya
 * zona, jadi jangan digeser lewat konversi zona apa pun.
 */
export function dateKeyFromDbDay(day: unknown): string {
  if (typeof day === "string") return day.slice(0, 10);
  if (day instanceof Date) {
    const y = day.getUTCFullYear();
    const m = String(day.getUTCMonth() + 1).padStart(2, "0");
    const d = String(day.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(day).slice(0, 10);
}

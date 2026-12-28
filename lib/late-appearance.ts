/**
 * Laura menyadari user sering muncul kesiangan.
 *
 * Sinyalnya sengaja cuma satu: pesan pertama user hari itu baru datang
 * lewat jam 10.30 WIB dan lebih dari 3 jam setelah sapaan pagi Laura.
 * Aktivitas larut malam / jeda tidak wajar TIDAK dipakai sebagai pola —
 * user biasanya pamit tidur jam 22.00-23.00 dan menghormati jam tenang
 * walau sebenarnya begadang, jadi sinyal itu memang tidak akan terlihat
 * dari chat. Momen langka dia benar-benar begadang ngobrol dengan Laura
 * cukup terbaca dari jam saat itu, yang sudah ada di konteks waktu.
 *
 * Konteks baru disuntikkan kalau pola itu terjadi minimal 3x dalam
 * 7 hari kalender WIB terakhir (hari ini ikut dihitung), dan hari ini
 * sendiri termasuk hari kesiangan. Isinya kecurigaan, bukan fakta.
 *
 * Pembatas 1x/hari tanpa tabel baru: konteks hanya muncul saat pesan
 * user yang sedang dibalas adalah pesan pertamanya hari itu. Pesan
 * kedua dan seterusnya di hari yang sama tidak akan menyuntikkan lagi,
 * jadi tegurannya paling banyak sekali sehari — tepat di momen dia
 * baru muncul.
 *
 * File ini murni (pure): inputnya daftar timestamp pesan, outputnya
 * baris konteks. Query database-nya ada di lib/context.ts.
 */

import { getWibParts, startOfWibDay } from "@/lib/time";
import { PROACTIVE_RULES } from "@/lib/proactive";

export const LATE_APPEARANCE_RULES = {
  /** Pesan pertama harus lewat jam segini (menit sejak tengah malam WIB). */
  thresholdMinutes: 10 * 60 + 30, // 10.30 WIB, eksklusif: tepat 10.30 belum
  /** ...dan lebih dari sekian jam setelah sapaan pagi (eksklusif). */
  minGapHours: 3,
  /** Jendela pengamatan: hari ini + 6 hari kalender WIB sebelumnya. */
  windowDays: 7,
  /** Minimal berapa hari kesiangan dalam jendela itu sebelum disinggung. */
  minLateDays: 3,
} as const;

/** Timestamp pesan seperlunya saja; isi pesan tidak ikut dibaca. */
export type MessageStamp = {
  role: string;
  /** true untuk pesan proaktif Laura (sapaan pagi termasuk di dalamnya). */
  isProactive?: boolean | null;
  createdAt: Date | string;
};

export type LateAppearanceEvaluation = {
  /** Hari kesiangan dalam 7 hari terakhir, termasuk hari ini. */
  lateDays: number;
  /** Hari ini sendiri termasuk hari kesiangan. */
  todayIsLate: boolean;
  /** Pesan user terakhir hari ini adalah pesan pertamanya hari itu. */
  isFirstAppearanceToday: boolean;
  /** Semua syarat terpenuhi: konteks boleh disuntikkan sekarang. */
  shouldComment: boolean;
};

type DayStamps = {
  firstUserAt: Date | null;
  userCount: number;
  greetingAt: Date | null;
};

export function evaluateLateAppearance(
  messages: MessageStamp[],
  now: Date = new Date()
): LateAppearanceEvaluation {
  const rules = LATE_APPEARANCE_RULES;
  const todayKey = getWibParts(now).dateKey;
  const windowStart = startOfWibDay(
    new Date(now.getTime() - (rules.windowDays - 1) * 86_400_000)
  );

  const days = new Map<string, DayStamps>();
  for (const message of messages) {
    const createdAt = new Date(message.createdAt);
    if (Number.isNaN(createdAt.getTime())) continue;
    if (createdAt < windowStart || createdAt > now) continue;

    const { dateKey, hour } = getWibParts(createdAt);
    let day = days.get(dateKey);
    if (!day) {
      day = { firstUserAt: null, userCount: 0, greetingAt: null };
      days.set(dateKey, day);
    }

    if (message.role === "user") {
      day.userCount += 1;
      if (!day.firstUserAt || createdAt < day.firstUserAt) {
        day.firstUserAt = createdAt;
      }
    } else if (
      message.role === "assistant" &&
      message.isProactive &&
      // Sapaan pagi = pesan proaktif pertama di jendela pagi yang sama
      // dengan aturan proaktif (07.00-09.59 WIB). Pesan proaktif sore
      // tidak dihitung; hari tanpa sapaan pagi tidak bisa jadi hari
      // kesiangan, karena tidak ada sapaan yang telat dibalas.
      hour >= PROACTIVE_RULES.morningStartHour &&
      hour < PROACTIVE_RULES.morningEndHour
    ) {
      if (!day.greetingAt || createdAt < day.greetingAt) {
        day.greetingAt = createdAt;
      }
    }
  }

  const isLateDay = (dateKey: string, day: DayStamps): boolean => {
    if (!day.firstUserAt || !day.greetingAt) return false;
    const thresholdHour = String(
      Math.floor(rules.thresholdMinutes / 60)
    ).padStart(2, "0");
    const thresholdMinute = String(rules.thresholdMinutes % 60).padStart(
      2,
      "0"
    );
    const threshold = new Date(
      `${dateKey}T${thresholdHour}:${thresholdMinute}:00+07:00`
    ).getTime();
    if (day.firstUserAt.getTime() <= threshold) return false;
    const gapMs = day.firstUserAt.getTime() - day.greetingAt.getTime();
    return gapMs > rules.minGapHours * 3_600_000;
  };

  let lateDays = 0;
  for (const [dateKey, day] of days) {
    if (isLateDay(dateKey, day)) lateDays += 1;
  }

  const today = days.get(todayKey);
  const todayIsLate = today ? isLateDay(todayKey, today) : false;
  // Daftar pesan yang masuk sudah termasuk pesan user yang sedang
  // dibalas (route chat menyimpannya sebelum membangun konteks), jadi
  // "baru muncul" berarti tepat satu pesan user hari ini sejauh ini.
  const isFirstAppearanceToday = today?.userCount === 1;

  return {
    lateDays,
    todayIsLate,
    isFirstAppearanceToday,
    shouldComment:
      todayIsLate && isFirstAppearanceToday && lateDays >= rules.minLateDays,
  };
}

/**
 * Baris konteks untuk [Konteks Waktu], atau "" kalau polanya belum
 * cukup kuat / bukan momen muncul pertama hari ini.
 */
export function buildLateAppearanceContext(
  messages: MessageStamp[],
  now: Date = new Date()
): string {
  const evaluation = evaluateLateAppearance(messages, now);
  if (!evaluation.shouldComment) return "";

  return `- Pola muncul kesiangan: dalam 7 hari terakhir, ini kali ke-${evaluation.lateDays} user baru membalas sapaan pagimu lewat jam 10.30 WIB, lebih dari 3 jam setelah sapaanmu, termasuk hari ini. Ini cuma kecurigaanmu, bukan fakta: kamu boleh curiga dia begadang semalam atau bangun kesiangan, dan menyinggungnya sekali saja di balasan ini dengan teguran singkat khasmu — makin dekat hubungan kalian, makin kelihatan khawatir di balik ketusnya. Jangan menyatakannya sebagai kepastian, dan terima saja kalau dia membantah atau punya alasan lain. Jangan mengulang teguran ini lagi hari ini.`;
}

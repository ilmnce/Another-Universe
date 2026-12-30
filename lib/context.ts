import { pool } from "@/lib/db";
import { formatNowWibLong, getWibParts, startOfWibDay } from "@/lib/time";
import { buildCalendarContext, getSpecialDay } from "@/lib/calendar";
import { buildAgendaContext } from "@/lib/agenda";
import { buildWeatherContext } from "@/lib/weather";
import {
  buildLateAppearanceContext,
  LATE_APPEARANCE_RULES,
  type MessageStamp,
} from "@/lib/late-appearance";
import { buildGoodnightContext, GOODNIGHT_RULES } from "@/lib/goodnight";
import {
  INTERNAL_JOKE_CATEGORY,
  MAX_INTERNAL_JOKES_IN_PROMPT,
} from "@/lib/memory-policy";

export function formatTimeGap(lastCreatedAt: Date | string | null): string {
  if (!lastCreatedAt) return "Ini pesan pertama di sesi ini.";

  const diffMs = Date.now() - new Date(lastCreatedAt).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffMin < 2) return "Baru saja (kurang dari 2 menit lalu).";
  if (diffMin < 60) return `${diffMin} menit yang lalu.`;
  if (diffHour < 24) return `${diffHour} jam yang lalu.`;
  return `${diffDay} hari yang lalu.`;
}

/**
 * Konteks pola muncul kesiangan (lihat lib/late-appearance.ts).
 * Hanya timestamp yang dibaca, lintas sesi karena user-nya satu orang
 * dan sapaan pagi bisa mendarat di sesi yang berbeda dari balasannya.
 * Gagal query = konteks dilewati, chat tetap jalan, sama seperti cuaca.
 */
async function loadLateAppearanceContext(userId: string, now: Date): Promise<string> {
  // Gerbang murah: sebelum 10.30 WIB hari ini tidak mungkin kesiangan,
  // jadi tidak perlu query sama sekali.
  const { hour, minute } = getWibParts(now);
  if (hour * 60 + minute < LATE_APPEARANCE_RULES.thresholdMinutes) return "";

  try {
    const since = startOfWibDay(
      new Date(
        now.getTime() - (LATE_APPEARANCE_RULES.windowDays - 1) * 86_400_000
      )
    );
    const { rows } = await pool.query(
      `select m.role, m.is_proactive, m.created_at from messages m join sessions s on s.id = m.session_id
       where s.user_id = $3 and m.created_at >= $1 and m.created_at <= $2
         and (m.role = 'user' or (m.role = 'assistant' and m.is_proactive = true))
       order by m.created_at asc`,
      [since, now, userId]
    );
    const stamps: MessageStamp[] = rows.map(
      (r: {
        role: string;
        is_proactive: boolean | null;
        created_at: Date | string;
      }) => ({
        role: r.role,
        isProactive: r.is_proactive,
        createdAt: r.created_at,
      })
    );
    return buildLateAppearanceContext(stamps, now);
  } catch (err) {
    console.error("Failed to load late-appearance pattern:", err);
    return "";
  }
}

/**
 * Konteks Laura pamit tidur duluan (lihat lib/goodnight.ts). Hanya
 * jumlah pesan user sejak tengah malam WIB yang dibaca, lintas sesi
 * karena user-nya satu orang; pesan yang sedang dibalas sudah
 * tersimpan, jadi hitungan 1 berarti ini pesan pertamanya malam ini.
 * Gagal query = konteks dilewati, chat tetap jalan, sama seperti cuaca.
 */
async function loadGoodnightContext(userId: string, now: Date): Promise<string> {
  // Gerbang murah: di luar jendela 00.00-04.59 WIB tidak perlu query.
  const { hour, minute } = getWibParts(now);
  const minutes = hour * 60 + minute;
  if (
    minutes < GOODNIGHT_RULES.startMinutes ||
    minutes >= GOODNIGHT_RULES.endMinutes
  ) {
    return "";
  }

  try {
    const { rows } = await pool.query(
      `select count(*)::int as count from messages m join sessions s on s.id = m.session_id
       where s.user_id = $3 and m.role = 'user' and m.created_at >= $1 and m.created_at <= $2`,
      [startOfWibDay(now), now, userId]
    );
    return buildGoodnightContext(rows[0]?.count ?? 0, now);
  } catch (err) {
    console.error("Failed to load goodnight context:", err);
    return "";
  }
}

export async function buildTimeContext(
  userId: string,
  lastUserMessageCreatedAt: Date | string | null,
  options: { includeLateAppearance?: boolean; includeGoodnight?: boolean } = {}
): Promise<string> {
  const now = new Date();
  const nowWib = formatNowWibLong(now);
  const calendar = buildCalendarContext(now);
  const isHoliday = getSpecialDay(now)?.kind === "libur";
  const agenda = buildAgendaContext(now, isHoliday);
  const weather = await buildWeatherContext();
  // Pola kesiangan hanya dinilai saat user baru mengirim pesan (route
  // chat). Di jalur proaktif user belum muncul, dan di jalur edit pesan
  // momennya bukan kemunculan pertama, jadi keduanya tidak ikut.
  const lateAppearance = options.includeLateAppearance
    ? await loadLateAppearanceContext(userId, now)
    : "";
  // Pamit tidur juga hanya dinilai di jalur chat: jalur proaktif sudah
  // berhenti oleh quiet hours, dan edit pesan bukan momen pamit.
  // Jendelanya (00.00-04.59) tidak tumpang tindih dengan kesiangan
  // (lewat 10.30), jadi tidak ada omelan ganda dalam satu balasan.
  const goodnight = options.includeGoodnight
    ? await loadGoodnightContext(userId, now)
    : "";
  const extra = [calendar, agenda, weather, lateAppearance, goodnight]
    .filter(Boolean)
    .join("\n");

  return `
[Konteks Waktu]
- Waktu sekarang: ${nowWib} WIB
- Jeda sejak pesan terakhir user: ${formatTimeGap(lastUserMessageCreatedAt)}${extra ? `\n${extra}` : ""}
Aturan: Gunakan informasi waktu ini secara natural hanya jika relevan (misalnya saat user baru muncul setelah lama menghilang atau ngobrol terlalu malam). Jangan menyebutkannya seperti robot.
`.trim();
}

export type UserMemoryRow = {
  category: string;
  content: string;
};

/**
 * Format memori untuk prompt. Internal jokes dipisah ke bagiannya
 * sendiri dengan batas jumlah, supaya candaan tidak menggeser memori
 * penting dari jatah `limit` dan tidak dipaksa muncul tiap chat:
 * Laura hanya boleh mengungkitnya saat konteksnya benar-benar
 * nyambung, sebagai celetukan singkat, tanpa dijelaskan sampai mati.
 */
export function formatUserMemoryContext(
  rows: UserMemoryRow[],
  limit = 30
): string {
  const regular = rows
    .filter((r) => r.category !== INTERNAL_JOKE_CATEGORY)
    .slice(0, limit);
  const jokes = rows
    .filter((r) => r.category === INTERNAL_JOKE_CATEGORY)
    .slice(0, MAX_INTERNAL_JOKES_IN_PROMPT);

  const sections: string[] = [];
  if (regular.length > 0) {
    const lines = regular.map((r) => `- [${r.category}] ${r.content}`);
    sections.push(
      `Informasi tentang user yang sedang ngobrol denganmu:\n${lines.join("\n")}`
    );
  }
  if (jokes.length > 0) {
    const lines = jokes.map((r) => `- ${r.content}`);
    sections.push(
      `Lelucon internal kalian berdua (hanya ungkit kalau konteks obrolan benar-benar nyambung, misalnya topik atau frasa pemicunya muncul lagi; jangan dipaksa muncul, jangan dijelaskan panjang lebar — cukup celetukan singkat yang hanya kalian berdua yang paham):\n${lines.join("\n")}`
    );
  }

  if (sections.length === 0) return "";
  return `\n\n${sections.join("\n\n")}`;
}

export async function getUserMemoryContext(userId: string, limit = 30): Promise<string> {
  try {
    // Dua query terpisah: memori biasa memakai jatah `limit` penuh
    // seperti sebelumnya, internal jokes jatah kecilnya sendiri.
    const [regularRes, jokeRes] = await Promise.all([
      pool.query(
        `SELECT category, key, content
         FROM user_memories
         WHERE user_id = $3 AND category <> $2
         ORDER BY updated_at DESC
         LIMIT $1`,
        [limit, INTERNAL_JOKE_CATEGORY, userId]
      ),
      pool.query(
        `SELECT category, key, content
         FROM user_memories
         WHERE user_id = $3 AND category = $2
         ORDER BY updated_at DESC
         LIMIT $1`,
        [MAX_INTERNAL_JOKES_IN_PROMPT, INTERNAL_JOKE_CATEGORY, userId]
      ),
    ]);

    return formatUserMemoryContext(
      [...regularRes.rows, ...jokeRes.rows],
      limit
    );
  } catch (err) {
    console.error("Failed to load user memories:", err);
    return "";
  }
}

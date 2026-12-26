import { pool } from "@/lib/db";
import { formatNowWibLong } from "@/lib/time";
import { buildCalendarContext, getSpecialDay } from "@/lib/calendar";
import { buildAgendaContext } from "@/lib/agenda";
import { buildWeatherContext } from "@/lib/weather";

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

export async function buildTimeContext(
  lastUserMessageCreatedAt: Date | string | null
): Promise<string> {
  const nowWib = formatNowWibLong();
  const calendar = buildCalendarContext();
  const isHoliday = getSpecialDay(new Date())?.kind === "libur";
  const agenda = buildAgendaContext(new Date(), isHoliday);
  const weather = await buildWeatherContext();
  const extra = [calendar, agenda, weather].filter(Boolean).join("\n");

  return `
[Konteks Waktu]
- Waktu sekarang: ${nowWib} WIB
- Jeda sejak pesan terakhir user: ${formatTimeGap(lastUserMessageCreatedAt)}${extra ? `\n${extra}` : ""}
Aturan: Gunakan informasi waktu ini secara natural hanya jika relevan (misalnya saat user baru muncul setelah lama menghilang atau ngobrol terlalu malam). Jangan menyebutkannya seperti robot.
`.trim();
}

export async function getUserMemoryContext(limit = 30): Promise<string> {
  try {
    const { rows } = await pool.query(
      `SELECT category, key, content
       FROM user_memories
       ORDER BY updated_at DESC
       LIMIT $1`,
      [limit]
    );

    if (rows.length === 0) return "";

    const lines = rows.map(
      (r: { category: string; content: string }) =>
        `- [${r.category}] ${r.content}`
    );
    return `\n\nInformasi tentang user yang sedang ngobrol denganmu:\n${lines.join("\n")}`;
  } catch (err) {
    console.error("Failed to load user memories:", err);
    return "";
  }
}

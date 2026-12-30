import { pool } from "@/lib/db";
import { ensureWorldTables } from "@/lib/world";
import { getWibDateKey, getWibParts } from "@/lib/time";

/**
 * Arsip sesi Story Mode per tanggal.
 *
 * Satu sesi story adalah satu kali user membuka Story Mode, yang
 * biasanya berarti satu lokasi. Sesi lama tidak ditimpa sesi baru:
 * sesudah konteks lokasi kedaluwarsa, sesi baru dibuat dan sesi lama
 * tetap terbaca di folder tanggalnya. Tanggal tanpa sesi story tetap
 * ditampilkan sebagai folder kosong.
 */

export interface StoryArchiveSession {
  id: string;
  title: string | null;
  location: string | null;
  createdAt: string;
  updatedAt: string;
  preview: string | null;
  messageCount: number;
  isActive: boolean;
}

export interface StoryArchiveDay {
  dateKey: string;
  label: string;
  sessions: StoryArchiveSession[];
}

const MAX_ARCHIVE_DAYS = 60;

function dateKeyPlusDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00+07:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return getWibParts(d).dateKey;
}

function formatDayLabel(dateKey: string, todayKey: string): string {
  if (dateKey === todayKey) return "Hari ini";
  if (dateKey === dateKeyPlusDays(todayKey, -1)) return "Kemarin";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${dateKey}T12:00:00+07:00`));
}

export async function listStoryArchive(
  userId: string,
  personaId: string,
  activeSessionId: string | null
): Promise<StoryArchiveDay[]> {
  await ensureWorldTables();
  const res = await pool.query(
    `select s.id, s.title, s.story_location, s.created_at,
            coalesce(max(m.created_at), s.created_at) as updated_at,
            count(m.id)::int as message_count,
            (select content from messages
             where session_id = s.id and role = 'assistant'
             order by id asc limit 1) as preview
     from sessions s
     left join messages m on m.session_id = s.id
     where s.user_id = $2 and coalesce(s.mode, 'chat') = 'story'
       and coalesce(s.persona_id, 'laura') = $1
     group by s.id
     order by s.created_at desc
     limit 200`,
    [personaId, userId]
  );

  const sessions: StoryArchiveSession[] = res.rows
    .filter((row) => (row.message_count ?? 0) > 0)
    .map((row) => ({
      id: String(row.id),
      title: row.title ?? null,
      location: row.story_location ?? null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      preview:
        typeof row.preview === "string"
          ? row.preview.replace(/\s+/g, " ").slice(0, 110)
          : null,
      messageCount: row.message_count ?? 0,
      isActive: String(row.id) === activeSessionId,
    }));

  const todayKey = getWibParts().dateKey;
  const byDay = new Map<string, StoryArchiveSession[]>();
  for (const session of sessions) {
    const key = getWibDateKey(session.createdAt);
    const list = byDay.get(key) ?? [];
    list.push(session);
    byDay.set(key, list);
  }

  // Rentang folder: dari sesi tertua sampai hari ini, dibatasi
  // MAX_ARCHIVE_DAYS hari terakhir supaya arsip tidak meledak.
  // Tanggal di antaranya yang tidak punya sesi tetap jadi folder kosong.
  const oldestKey = sessions.length
    ? getWibDateKey(sessions[sessions.length - 1].createdAt)
    : todayKey;
  const floorKey = dateKeyPlusDays(todayKey, -(MAX_ARCHIVE_DAYS - 1));
  const startKey = oldestKey > floorKey ? oldestKey : floorKey;

  const days: StoryArchiveDay[] = [];
  for (
    let key = todayKey;
    key >= startKey;
    key = dateKeyPlusDays(key, -1)
  ) {
    days.push({
      dateKey: key,
      label: formatDayLabel(key, todayKey),
      sessions: byDay.get(key) ?? [],
    });
    if (key === startKey) break;
  }
  return days;
}

/** Ringkasan sesi story sebelumnya untuk konteks sesi baru. */
export async function getPreviousStorySummary(
  userId: string,
  personaId: string,
  excludeSessionId: string | null
): Promise<string> {
  try {
    await ensureWorldTables();
    const res = await pool.query(
      `select s.id, s.story_location, s.created_at,
              (select string_agg(content, E'\n' order by id)
               from (select content, id from messages
                     where session_id = s.id
                     order by id desc limit 6) tail) as tail
       from sessions s
       where s.user_id = $3 and coalesce(s.mode, 'chat') = 'story'
         and coalesce(s.persona_id, 'laura') = $1
         and ($2::uuid is null or s.id <> $2::uuid)
         and exists (select 1 from messages where session_id = s.id)
       order by s.created_at desc
       limit 1`,
      [personaId, excludeSessionId, userId]
    );
    const row = res.rows[0];
    if (!row?.tail) return "";
    const when = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(row.created_at));
    const place = row.story_location
      ? ` di ${row.story_location}`
      : "";
    return `\n\n[Ringkasan Sesi Story Sebelumnya]\nSesi story terakhir${place}, dimulai ${when} WIB. Ini ingatanmu tentang pertemuan itu, pakai secara natural. Sesi itu sudah selesai dan kamu sudah berpindah tempat, jangan melanjutkan adegannya seolah masih di sana.\n${String(row.tail).replace(/\s+/g, " ").slice(0, 1600)}`;
  } catch {
    return "";
  }
}

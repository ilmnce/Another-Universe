import { pool } from "@/lib/db";
import { ensureWorldTables } from "@/lib/world";

/**
 * Query sesi bersama.
 *
 * "Sesi aktif" di seluruh app artinya sesi dengan aktivitas terakhir
 * paling baru (pesan terakhir), bukan sesi yang paling baru dibuat —
 * supaya membuat sesi kosong lalu kembali ke sesi lama tidak memindahkan
 * target pesan proaktif dan ringkasan Inspector ke sesi kosong itu.
 */

export type SessionListItem = {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  preview: string | null;
  messageCount: number;
};

const MOST_ACTIVE_ORDER = `coalesce(max(m.created_at), s.created_at) desc`;

/**
 * Lumi Rosvellvet adalah Lily itu sendiri, jadi riwayat chat persona
 * eksperimental dan Lily lama digabung jadi satu daftar sesi.
 * Baris sesi aslinya tidak diubah atau dihapus.
 */
function personaIdsFor(personaId: string): string[] {
  return personaId === "lily-experimental"
    ? ["lily-experimental", "lily-rosvellvet"]
    : [personaId];
}

export async function listSessions(
  userId: string,
  limit = 50,
  mode: "chat" | "story" = "chat",
  personaId = "laura"
): Promise<SessionListItem[]> {
  await ensureWorldTables();
  const res = await pool.query(
    `select s.id, s.title, s.created_at,
            coalesce(max(m.created_at), s.created_at) as updated_at,
            count(m.id)::int as message_count,
            (select content from messages
             where session_id = s.id
             order by id desc limit 1) as preview
     from sessions s
     left join messages m on m.session_id = s.id
     where s.user_id = $4 and coalesce(s.mode, 'chat') = $2 and coalesce(s.persona_id, 'laura') = any($3)
     group by s.id
     order by ${MOST_ACTIVE_ORDER}
     limit $1`,
    [limit, mode, personaIdsFor(personaId), userId]
  );
  return res.rows.map((row) => ({
    id: row.id,
    title: row.title ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    preview:
      typeof row.preview === "string"
        ? row.preview.slice(0, 80)
        : null,
    messageCount: row.message_count ?? 0,
  }));
}

/** Id sesi paling baru beraktivitas, atau null kalau belum ada sesi. */
export async function getMostActiveSessionId(
  userId: string,
  mode: "chat" | "story" = "chat",
  personaId = "laura"
): Promise<string | null> {
  await ensureWorldTables();
  const res = await pool.query(
    `select s.id
     from sessions s
     left join messages m on m.session_id = s.id
     where s.user_id = $3 and coalesce(s.mode, 'chat') = $1 and coalesce(s.persona_id, 'laura') = any($2)
     group by s.id
     order by ${MOST_ACTIVE_ORDER}
     limit 1`,
    [mode, personaIdsFor(personaId), userId]
  );
  return res.rows[0]?.id ?? null;
}

export async function createSession(
  userId: string,
  title = "Obrolan baru",
  mode: "chat" | "story" = "chat",
  personaId = "laura"
): Promise<string> {
  await ensureWorldTables();
  const res = await pool.query(
    "insert into sessions (title, mode, persona_id, user_id) values ($1, $2, $3, $4) returning id",
    [title, mode, personaId, userId]
  );
  return res.rows[0].id;
}

export async function sessionExists(userId: string, sessionId: string): Promise<boolean> {
  const res = await pool.query("select 1 from sessions where id = $1 and user_id = $2", [
    sessionId, userId,
  ]);
  return res.rows.length > 0;
}

/** Judul bawaan yang boleh diganti otomatis oleh pesan pertama user. */
export const DEFAULT_SESSION_TITLES = ["Curhat Bot", "Obrolan baru", "Sesi Baru"];

/**
 * Beri judul sesi dari pesan pertama user, hanya kalau judulnya masih
 * bawaan. Kegagalan di sini tidak boleh menjatuhkan chat.
 */
export async function maybeAutoTitleSession(
  userId: string,
  sessionId: string,
  firstUserText: string
): Promise<void> {
  const title = firstUserText.trim().replace(/\s+/g, " ").slice(0, 48);
  if (!title) return;
  try {
    await pool.query(
      `update sessions set title = $1
       where id = $2 and user_id = $4 and (title is null or title = any($3))`,
      [title, sessionId, DEFAULT_SESSION_TITLES, userId]
    );
  } catch (err) {
    console.error("Failed to auto-title session:", err);
  }
}

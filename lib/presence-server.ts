import { pool } from "@/lib/db";
import { computePresence, type Presence, type PresenceStatus } from "@/lib/presence";
import { getCharacter } from "@/lib/characters";
import { LAURA_RHYTHM, type PersonaRhythm } from "@/lib/rhythm";

/**
 * Override kehadiran di database per user dan per persona: tombol
 * "Balas sekarang" dan balasan yang baru selesai membuat persona
 * online sebentar, mengalahkan jadwal ritmenya.
 */
async function ensureTable() {
  await pool.query(
    `create table if not exists presence_state (
       id text primary key,
       forced_status text,
       forced_until timestamptz,
       updated_at timestamptz not null default now()
     )`
  );
}

/**
 * Geseran peluang kecil yang berubah perlahan mengikuti median
 * personalitas dan pola jam balasan di log. Karakter yang median
 * kedekatannya tinggi dan yang memang sering membalas di jam ini
 * sedikit lebih mungkin online. Dibatasi kecil supaya bentuk kurva
 * ritme dasarnya tidak berubah.
 */
const adjustCache = new Map<string, { value: number; until: number }>();

async function rhythmAdjust(userId: string, personaId: string): Promise<number> {
  const key = `${userId}:${personaId}`;
  const cached = adjustCache.get(key);
  if (cached && cached.until > Date.now()) return cached.value;
  let value = 0;
  try {
    const [medianRes, hourRes] = await Promise.all([
      pool.query(
        `select metrics from persona_personality_median
         where user_id = $1 and persona_id = $2 limit 1`,
        [userId, personaId]
      ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
      pool.query(
        `select extract(hour from m.created_at at time zone 'Asia/Jakarta')::int as hour,
                count(*)::int as total
         from messages m join sessions s on s.id = m.session_id
         where s.user_id = $1 and coalesce(s.persona_id, 'laura') = $2
           and m.role = 'assistant'
         group by 1`,
        [userId, personaId]
      ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
    ]);
    const metrics = (medianRes.rows[0]?.metrics ?? {}) as Record<string, unknown>;
    const closeness = typeof metrics.closeness === "number" ? metrics.closeness : null;
    if (closeness !== null) value += (closeness - 0.5) * 0.06;

    const total = hourRes.rows.reduce(
      (sum, row) => sum + Number(row.total ?? 0),
      0
    );
    if (total >= 12) {
      const nowHour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          hour12: false,
        }).format(new Date())
      ) % 24;
      const atHour = hourRes.rows
        .filter((row) => Math.abs(Number(row.hour) - nowHour) <= 1)
        .reduce((sum, row) => sum + Number(row.total ?? 0), 0);
      // Merata sepanjang hari berarti sekitar 3/24 balasan di jendela ini.
      value += Math.min(0.05, Math.max(-0.03, (atHour / total - 0.125) * 0.2));
    }
  } catch {
    value = 0;
  }
  value = Math.min(0.08, Math.max(-0.08, value));
  adjustCache.set(key, { value, until: Date.now() + 10 * 60_000 });
  return value;
}

export async function getPresence(
  userId: string,
  personaId = "laura",
  rhythm?: PersonaRhythm | null
): Promise<Presence> {
  try {
    await ensureTable();
    const [stateRes, lastRes, character, adjust] = await Promise.all([
      pool.query(
        `select forced_status, forced_until from presence_state where user_id = $1 and persona_id = $2 limit 1`,
        [userId, personaId]
      ),
      pool.query(
        `select m.created_at from messages m join sessions s on s.id = m.session_id where m.role = 'assistant' and s.user_id = $1 and coalesce(s.persona_id, 'laura') = $2
         order by m.id desc limit 1`,
        [userId, personaId]
      ),
      rhythm ? Promise.resolve(null) : getCharacter(userId, personaId).catch(() => null),
      rhythmAdjust(userId, personaId),
    ]);
    const row = stateRes.rows[0];
    return computePresence(new Date(), {
      personaId,
      rhythm: rhythm ?? character?.rhythm ?? LAURA_RHYTHM,
      adjust,
      forcedStatus: (row?.forced_status as PresenceStatus | null) ?? null,
      forcedUntil: row?.forced_until ?? null,
      lastAssistantAt: lastRes.rows[0]?.created_at ?? null,
    });
  } catch (err) {
    console.error("Presence gagal dimuat, pakai jadwal saja:", err);
    return computePresence(new Date(), { personaId, rhythm: rhythm ?? LAURA_RHYTHM });
  }
}

export async function forcePresence(
  userId: string,
  status: PresenceStatus,
  minutes: number,
  personaId = "laura"
): Promise<Presence> {
  await ensureTable();
  await pool.query(
    `insert into presence_state (id, forced_status, forced_until, updated_at, user_id, persona_id)
     values ($3 || ':' || $4, $1, now() + ($2 || ' minutes')::interval, now(), $3::uuid, $4)
     on conflict (user_id, persona_id) do update
       set forced_status = excluded.forced_status,
           forced_until = excluded.forced_until,
           updated_at = now()`,
    [status, String(minutes), userId, personaId]
  );
  return getPresence(userId, personaId);
}

export async function clearForcedPresence(
  userId: string,
  personaId = "laura"
): Promise<Presence> {
  await ensureTable();
  await pool.query(
    `update presence_state set forced_status = null, forced_until = null, updated_at = now()
     where user_id = $1 and persona_id = $2`,
    [userId, personaId]
  );
  return getPresence(userId, personaId);
}

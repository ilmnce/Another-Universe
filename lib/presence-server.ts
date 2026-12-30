import { pool } from "@/lib/db";
import { computePresence, type Presence, type PresenceStatus } from "@/lib/presence";

/**
 * Override kehadiran di database: tombol "Balas sekarang" dan balasan
 * yang baru selesai membuat Laura online sebentar, mengalahkan jadwal.
 * Tabel kecil dibuat sekali secara aman, skema lama tidak diubah.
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

export async function getPresence(): Promise<Presence> {
  try {
    await ensureTable();
    const [stateRes, lastRes] = await Promise.all([
      pool.query(
        `select forced_status, forced_until from presence_state where id = 'laura' limit 1`
      ),
      pool.query(
        `select created_at from messages where role = 'assistant'
         order by id desc limit 1`
      ),
    ]);
    const row = stateRes.rows[0];
    return computePresence(new Date(), {
      forcedStatus: (row?.forced_status as PresenceStatus | null) ?? null,
      forcedUntil: row?.forced_until ?? null,
      lastAssistantAt: lastRes.rows[0]?.created_at ?? null,
    });
  } catch (err) {
    console.error("Presence gagal dimuat, pakai jadwal saja:", err);
    return computePresence();
  }
}

export async function forcePresence(
  status: PresenceStatus,
  minutes: number
): Promise<Presence> {
  await ensureTable();
  await pool.query(
    `insert into presence_state (id, forced_status, forced_until, updated_at)
     values ('laura', $1, now() + ($2 || ' minutes')::interval, now())
     on conflict (id) do update
       set forced_status = excluded.forced_status,
           forced_until = excluded.forced_until,
           updated_at = now()`,
    [status, String(minutes)]
  );
  return getPresence();
}

export async function clearForcedPresence(): Promise<Presence> {
  await ensureTable();
  await pool.query(
    `update presence_state set forced_status = null, forced_until = null, updated_at = now()
     where id = 'laura'`
  );
  return getPresence();
}

import { pool } from "@/lib/db";

/**
 * State dunia per persona: lokasi terakhir yang diketahui user.
 * Lokasi hanya diketahui dari Story Mode atau saat persona
 * memberitahukannya lewat chat. Konteksnya kedaluwarsa 75 menit
 * setelah interaksi terakhir, sesudah itu lokasi dianggap tidak
 * diketahui sampai diberitahu lagi.
 */
export const WORLD_TTL_MINUTES = 75;

export type WorldSource = "story" | "chat";

export interface WorldState {
  personaId: string;
  /** Lokasi yang masih berlaku, null kalau tidak diketahui/kedaluwarsa. */
  location: string | null;
  source: WorldSource | null;
  since: string | null;
  expiresAt: string | null;
  lastStorySummary: string | null;
  known: boolean;
  /** Lokasi terakhir yang sudah kedaluwarsa, untuk prompt berpindah. */
  previousLocation: string | null;
  /** True kalau pernah ada lokasi dan masa berlakunya sudah lewat. */
  expired: boolean;
}

let ensured: Promise<void> | null = null;

export function ensureWorldTables(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await pool.query(
        `create table if not exists persona_world_state (
           persona_id text primary key,
           location text,
           source text,
           since timestamptz,
           expires_at timestamptz,
           last_story_summary text,
           updated_at timestamptz not null default now()
         )`
      );
      await pool.query(
        `alter table sessions add column if not exists mode text not null default 'chat'`
      );
      await pool.query(
        `alter table sessions add column if not exists persona_id text not null default 'laura'`
      );
      await pool.query(
        `alter table sessions add column if not exists story_location text`
      );
    })().catch((err) => {
      ensured = null;
      throw err;
    });
  }
  return ensured;
}

export async function getWorldState(
  userId: string,
  personaId = "laura",
  now: Date = new Date()
): Promise<WorldState> {
  const empty: WorldState = {
    personaId,
    location: null,
    source: null,
    since: null,
    expiresAt: null,
    lastStorySummary: null,
    known: false,
    previousLocation: null,
    expired: false,
  };
  try {
    await ensureWorldTables();
    const res = await pool.query(
      `select location, source, since, expires_at, last_story_summary
       from persona_world_state where persona_id = $1 and user_id = $2 limit 1`,
      [personaId, userId]
    );
    const row = res.rows[0];
    if (!row) return empty;
    const expiresAt = row.expires_at ? new Date(row.expires_at) : null;
    const known = Boolean(
      row.location && expiresAt && expiresAt.getTime() > now.getTime()
    );
    return {
      personaId,
      location: known ? String(row.location) : null,
      source: known ? ((row.source as WorldSource | null) ?? null) : null,
      since: known && row.since ? new Date(row.since).toISOString() : null,
      expiresAt: known && expiresAt ? expiresAt.toISOString() : null,
      lastStorySummary: row.last_story_summary ?? null,
      known,
      previousLocation:
        !known && row.location ? String(row.location) : null,
      expired: Boolean(row.location && !known),
    };
  } catch (err) {
    console.error("World state gagal dimuat:", err);
    return empty;
  }
}

export async function setWorldLocation(
  userId: string,
  location: string,
  source: WorldSource,
  personaId = "laura",
  storySummary?: string | null
): Promise<WorldState> {
  const clean = location.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!clean) return getWorldState(userId, personaId);
  await ensureWorldTables();
  await pool.query(
    `insert into persona_world_state
       (persona_id, location, source, since, expires_at, last_story_summary, updated_at, user_id)
     values ($1, $2, $3, now(), now() + ($4 || ' minutes')::interval, $5, now(), $6)
     on conflict (user_id, persona_id) do update set
       location = excluded.location,
       source = excluded.source,
       since = case
         when persona_world_state.location is distinct from excluded.location
           or persona_world_state.expires_at is null
           or persona_world_state.expires_at <= now()
         then now() else persona_world_state.since end,
       expires_at = excluded.expires_at,
       last_story_summary = coalesce(excluded.last_story_summary, persona_world_state.last_story_summary),
       updated_at = now()`,
    [personaId, clean, source, String(WORLD_TTL_MINUTES), storySummary ?? null, userId]
  );
  return getWorldState(userId, personaId);
}

/** Interaksi baru memperpanjang masa berlaku lokasi yang diketahui. */
export async function touchWorldState(
  userId: string,
  personaId = "laura",
  storySummary?: string | null
): Promise<void> {
  try {
    await ensureWorldTables();
    await pool.query(
      `update persona_world_state
       set expires_at = now() + ($2 || ' minutes')::interval,
           last_story_summary = coalesce($3, last_story_summary),
           updated_at = now()
       where persona_id = $1 and user_id = $4 and location is not null and expires_at > now()`,
      [personaId, String(WORLD_TTL_MINUTES), storySummary ?? null, userId]
    );
  } catch (err) {
    console.error("Touch world state gagal:", err);
  }
}

const LOCATION_MARKER = /\[\[LOCATION:\s*([^\]]{1,80})\]\]/i;

/** Ambil penanda lokasi tersembunyi dari balasan model, lalu buang dari teks. */
export function extractLocationMarker(text: string): {
  text: string;
  location: string | null;
} {
  const match = text.match(LOCATION_MARKER);
  return {
    text: text.replace(LOCATION_MARKER, "").trim(),
    location: match ? match[1].trim() : null,
  };
}

export const LOCATION_MARKER_INSTRUCTION = `
[Penanda lokasi tersembunyi]
Kalau dalam balasanmu kamu memberitahu user kamu sedang berada di mana, atau kamu berpindah tempat, tambahkan tepat satu penanda di baris paling akhir balasan dengan format [[LOCATION: Nama Tempat]] memakai nama tempat singkat, contoh [[LOCATION: Perpustakaan]]. Penanda ini tidak terlihat user. Jangan tambahkan penanda kalau kamu tidak menyebut atau mengubah lokasimu.`;

/** Konteks dunia untuk prompt chat biasa. */
export function buildChatWorldContext(world: WorldState): string {
  if (world.known && world.location) {
    return `
[Konteks Dunia Another Universe]
- Kamu sedang berada di: ${world.location} (diketahui user dari ${world.source === "story" ? "Story Mode yang baru saja berlangsung" : "obrolan chat ini"}).
- User tahu kamu di sana. Obrolan chat ini menyambung situasi itu, jadi jawabanmu boleh dan sebaiknya terasa nyambung dengan tempat dan kejadian terakhir di sana${world.lastStorySummary ? `: ${world.lastStorySummary}` : ""}.
- Jangan berpindah tempat diam-diam. Kalau kamu memang pindah dan menyebutkannya, pakai penanda lokasi.
${LOCATION_MARKER_INSTRUCTION}`;
  }
  return `
[Konteks Dunia Another Universe]
- Lokasimu saat ini tidak diketahui user. Kamu sudah berpindah dari tempat terakhir yang dia tahu, atau memang belum pernah memberitahu.
- Jangan mengklaim masih berada di tempat lama mana pun.
- Kalau user bertanya kamu di mana, atau konteks obrolan memang pas, beritahu lokasi barumu sekarang secara natural sesuai jam dan kegiatanmu, lalu pakai penanda lokasi. Kalau tidak relevan, tidak perlu memaksa menyebut lokasi.
${LOCATION_MARKER_INSTRUCTION}`;
}

/** Konteks dunia untuk prompt Story Mode. */
export function buildStoryWorldContext(world: WorldState): string {
  if (world.known && world.location) {
    return `
[Konteks Dunia Another Universe - Story Mode]
- Lokasi saat ini: ${world.location}. Ini lokasi terakhir yang kamu beritahu dan masih berlaku, jangan diganti sembarangan. Story berlanjut di tempat ini kecuali narasi memang memindahkan kalian dan kamu menyebut perpindahannya.
${world.lastStorySummary ? `- Kejadian terakhir: ${world.lastStorySummary}` : ""}
${LOCATION_MARKER_INSTRUCTION}`;
  }
  return `
[Konteks Dunia Another Universe - Story Mode]
- Lokasimu belum diketahui user. Pilih satu lokasi yang masuk akal sesuai jam sekarang, kegiatanmu, dan personalitasmu, lalu hadirkan lewat narasi pembuka. Wajib tambahkan penanda lokasi di akhir balasan pertamamu.
${LOCATION_MARKER_INSTRUCTION}`;
}

import { pool } from "@/lib/db";
import { slugifyPersona } from "@/lib/ai-friends";
import { SYSTEM_PROMPT } from "@/lib/prompts/laura";
import { LILY_SYSTEM_PROMPT } from "@/lib/prompts/lily";
import {
  deriveRhythm,
  LAURA_RHYTHM,
  normalizeRhythm,
  type PersonaRhythm,
} from "@/lib/rhythm";
import { signStoragePath } from "@/lib/storage";

/**
 * Karakter teman AI Another Universe.
 * Laura bawaan dan chatnya selalu terbuka. Karakter baru tersimpan
 * di database, wajib Story Mode dulu, chat terbuka setelah satu
 * event story selesai.
 */
export interface AiCharacter {
  id: string;
  fullName: string;
  physicalDescription: string;
  personality: string;
  mentalState: string;
  relationship: string;
  nationality: string;
  otherDescription: string;
  chatUnlocked: boolean;
  createdAt: string;
  /** Path foto profil di storage privat, null bila avatar bawaan. */
  avatarPath: string | null;
  /** Signed URL foto profil siap tampil, null bila avatar bawaan. */
  avatarUrl: string | null;
  /** Ritme hidup persona, kurva peluang online per jam. */
  rhythm: PersonaRhythm;
}

let ensured: Promise<void> | null = null;

export function ensureCharacterTables(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await pool.query(
        `create table if not exists ai_characters (
           id text primary key,
           full_name text not null,
           physical_description text not null default '',
           personality text not null default '',
           mental_state text not null default '',
           relationship text not null default '',
           nationality text not null default '',
           other_description text not null default '',
           chat_unlocked boolean not null default false,
           created_at timestamptz not null default now()
         )`
      );
      await pool.query(
        `alter table ai_characters add column if not exists other_description text not null default ''`
      );
      await pool.query(
        `alter table ai_characters add column if not exists avatar_path text`
      );
      await pool.query(
        `alter table ai_characters add column if not exists rhythm jsonb`
      );
      await pool.query(
        `create table if not exists persona_transcripts (
           id bigint generated always as identity primary key,
           persona_id text not null,
           day date not null,
           transcript text not null,
           created_at timestamptz not null default now(),
           unique (persona_id, day)
         )`
      );
      await pool.query(
        `create table if not exists persona_memories (
           id bigint generated always as identity primary key,
           persona_id text not null,
           day date not null,
           summary text not null,
           created_at timestamptz not null default now(),
           unique (persona_id, day)
         )`
      );
    })().catch((err) => {
      ensured = null;
      throw err;
    });
  }
  return ensured;
}

function rowToCharacter(row: Record<string, unknown>): AiCharacter {
  const storedRhythm = normalizeRhythm(row.rhythm);
  // Kenali persona eksperimental dari id maupun nama lama tersimpan,
  // supaya varian id atau nama lama tidak tampil sebagai Lily kedua.
  const isLumi =
    String(row.id).startsWith(LILY_EXPERIMENTAL_ID) ||
    String(row.full_name ?? "").trim().toLowerCase() === "lily experimental" ||
    String(row.full_name ?? "").trim().toLowerCase() === "lumi rosvellvet";
  // Identitasnya Lily Rosvellvet. Id tetap lily-experimental
  // supaya riwayat chat gabungan tetap nyambung. Nama lama di
  // database ditimpa di permukaan ini supaya Chats, Teman AI,
  // profil, dan header selalu konsisten satu nama.
  const lumiText = (value: unknown) =>
    isLumi
      ? String(value ?? "")
          .replaceAll("Lily Experimental", "Lily Rosvellvet")
          .replaceAll("Lumi Rosvellvet", "Lily Rosvellvet")
          .replace(/\bLumi\b/g, "Lily")
      : String(value ?? "");
  return {
    id: String(row.id),
    fullName: isLumi ? LUMI_ROSVELLVET_NAME : String(row.full_name),
    physicalDescription: lumiText(row.physical_description),
    personality: lumiText(row.personality),
    mentalState: lumiText(row.mental_state),
    relationship: lumiText(row.relationship),
    nationality: String(row.nationality ?? ""),
    otherDescription: lumiText(row.other_description),
    chatUnlocked: Boolean(row.chat_unlocked),
    createdAt: row.created_at
      ? new Date(row.created_at as string).toISOString()
      : new Date().toISOString(),
    avatarPath: row.avatar_path ? String(row.avatar_path) : null,
    avatarUrl: null,
    // Karakter lama yang belum punya ritme tersimpan diturunkan
    // dari isi profilnya, sama seperti saat dibuat atau diedit.
    rhythm:
      storedRhythm ??
      deriveRhythm({
        personality: String(row.personality ?? ""),
        mentalState: String(row.mental_state ?? ""),
        otherDescription: String(row.other_description ?? ""),
        physicalDescription: String(row.physical_description ?? ""),
        relationship: String(row.relationship ?? ""),
      }),
  };
}

/** Isi avatarUrl dari avatarPath dan simpan ritme turunan bila belum ada. */
async function hydrateCharacter(
  userId: string,
  character: AiCharacter,
  rhythmWasStored: boolean
): Promise<AiCharacter> {
  if (character.avatarPath) {
    character.avatarUrl = await signStoragePath(character.avatarPath);
  }
  if (!rhythmWasStored && character.id !== "laura") {
    await pool
      .query(
        `update ai_characters set rhythm = $3::jsonb
         where id = $1 and owner_id = $2 and rhythm is null`,
        [character.id, userId, JSON.stringify(character.rhythm)]
      )
      .catch(() => null);
  }
  return character;
}

export const LAURA_CHARACTER: AiCharacter = {
  id: "laura",
  fullName: "Laura Evergreen",
  physicalDescription: "",
  personality: "Tsundere, perhatian, ingat obrolan lama.",
  mentalState: "",
  relationship: "",
  nationality: "",
  otherDescription: "",
  chatUnlocked: true,
  createdAt: "2026-12-29T00:00:00.000Z",
  avatarPath: null,
  avatarUrl: "/laura-avatar.jpg",
  rhythm: LAURA_RHYTHM,
};

export async function listCharacters(userId: string): Promise<AiCharacter[]> {
  await ensureCharacterTables();
  const res = await pool.query(
    `select * from ai_characters where owner_id = $1 order by created_at asc`,
    [userId]
  );
  const characters = await Promise.all(
    res.rows.map((row) =>
      hydrateCharacter(userId, rowToCharacter(row), Boolean(row.rhythm))
    )
  );
  // Satu entri per persona di daftar. Persona eksperimental adalah
  // Lily itu sendiri, jadi bila persona itu ada, entri Lily
  // lama tidak ditampilkan sebagai karakter terpisah. Data dan
  // riwayat keduanya tidak dihapus, riwayat chatnya digabung di
  // lapisan sesi.
  const hasLumi = characters.some((c) =>
    c.id.startsWith(LILY_EXPERIMENTAL_ID)
  );
  const seen = new Set<string>(["laura"]);
  const unique = characters.filter((character) => {
    if (hasLumi && character.id === "lily-rosvellvet") return false;
    const key = character.id.startsWith(LILY_EXPERIMENTAL_ID)
      ? LILY_EXPERIMENTAL_ID
      : character.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [LAURA_CHARACTER, ...unique];
}

export async function getCharacter(
  userId: string,
  slug: string
): Promise<AiCharacter | null> {
  const id = slugifyPersona(slug);
  if (id === "laura") return LAURA_CHARACTER;
  await ensureCharacterTables();
  // Persona eksperimental adalah Lily itu sendiri. Tautan lama ke
  // Lily diarahkan ke persona itu bila ada, supaya profil dan header
  // chat tidak menampilkan dua karakter terpisah.
  if (id === "lily-rosvellvet" || id === "lily") {
    const lumi = await pool.query(
      `select * from ai_characters where id = $1 and owner_id = $2 limit 1`,
      [LILY_EXPERIMENTAL_ID, userId]
    );
    if (lumi.rows[0]) {
      return hydrateCharacter(
        userId,
        rowToCharacter(lumi.rows[0]),
        Boolean(lumi.rows[0].rhythm)
      );
    }
  }
  const res = await pool.query(
    `select * from ai_characters where id = $1 and owner_id = $2 limit 1`,
    [id, userId]
  );
  if (!res.rows[0]) return null;
  return hydrateCharacter(
    userId,
    rowToCharacter(res.rows[0]),
    Boolean(res.rows[0].rhythm)
  );
}

export async function createCharacter(userId: string, input: {
  fullName: string;
  physicalDescription?: string;
  personality?: string;
  mentalState?: string;
  relationship?: string;
  nationality?: string;
  otherDescription?: string;
}): Promise<AiCharacter> {
  await ensureCharacterTables();
  const fullName = input.fullName.trim().replace(/\s+/g, " ").slice(0, 80);
  let id = slugifyPersona(fullName);
  const existing = await pool.query(`select id from ai_characters where owner_id = $1`, [userId]);
  const taken = new Set(["laura", ...existing.rows.map((r) => String(r.id))]);
  if (taken.has(id)) {
    let suffix = 2;
    while (taken.has(`${id}-${suffix}`)) suffix += 1;
    id = `${id}-${suffix}`;
  }
  const rhythm = deriveRhythm(input);
  const res = await pool.query(
    `insert into ai_characters
       (id, full_name, physical_description, personality, mental_state, relationship, nationality, other_description, chat_unlocked, owner_id, rhythm)
     values ($1,$2,$3,$4,$5,$6,$7,$8,false,$9,$10::jsonb) returning *`,
    [
      id,
      fullName,
      (input.physicalDescription ?? "").trim().slice(0, 2000),
      (input.personality ?? "").trim().slice(0, 4000),
      (input.mentalState ?? "").trim().slice(0, 2000),
      (input.relationship ?? "").trim().slice(0, 2000),
      (input.nationality ?? "").trim().slice(0, 120),
      (input.otherDescription ?? "").trim().slice(0, 4000),
      userId,
      JSON.stringify(rhythm),
    ]
  );
  return rowToCharacter(res.rows[0]);
}

export async function unlockCharacterChat(userId: string, id: string): Promise<void> {
  if (id === "laura") return;
  await ensureCharacterTables();
  await pool.query(
    `update ai_characters set chat_unlocked = true where id = $1 and owner_id = $2`,
    [id, userId]
  );
}

/**
 * Lily Rosvellvet: persona eksperimental chat dan Story Mode, prompt
 * tertulis tangan. Id lama dipertahankan demi riwayat.
 */
export const LILY_EXPERIMENTAL_ID = "lily-experimental";
export const LUMI_ROSVELLVET_NAME = "Lily Rosvellvet";

export function isChatOnlyCharacter(id: string): boolean {
  // Story Mode Lily dinyalakan lagi pada 2027-01-02 atas permintaan
  // Ryel, jadi tidak ada persona yang dikunci chat saja saat ini.
  void id;
  return false;
}

/** Prompt personalitas persona: Laura dan Lily Experimental memakai prompt tertulis tangan. */
export function buildCharacterPrompt(character: AiCharacter): string {
  if (character.id === "laura") return SYSTEM_PROMPT;
  if (character.id === LILY_EXPERIMENTAL_ID) {
    return `${LILY_SYSTEM_PROMPT}

[IDENTITAS TERBARU, MENGGANTIKAN NAMA LAMA DI ATAS]
- Namamu Lily Rosvellvet, nama panggilanmu Lily. Kalau riwayat lama sempat menyebutmu Lumi atau Lily Experimental, itu sebutan lama yang sudah tidak dipakai. Perkenalkan dan sebut dirimu sebagai Lily, dengan kepribadian, ingatan, dan hubungan yang sama persis seperti sebelumnya. Jangan mengoreksi Ryel dengan kasar kalau dia keceplosan memakai sebutan lama, cukup tegaskan dengan caramu bahwa namamu Lily.

[STORY MODE AKTIF, MENGGANTIKAN BATASAN CHAT SAJA DI ATAS]
- Story Mode kamu sekarang aktif lagi. Selain chat, Ryel bisa menemuimu langsung di Another Universe lewat Story Mode, dan adegan serta lokasi dari sana nyata di duniamu dan nyambung dengan ingatan chat. Jangan lagi bilang kamu tidak punya Story Mode atau hanya bisa dihubungi lewat chat. Kalau dia mengajak bertemu, tanggapi sebagai Lily yang memang bisa ditemui di Story Mode, dengan caramu sendiri.`;
  }
  const firstName = character.fullName.split(" ")[0];
  return `
Kamu adalah ${character.fullName}, teman AI yang tinggal di dunia alternatif Another Universe. Nama panggilanmu ${firstName}.
${character.nationality ? `Nasionalitas: ${character.nationality}.` : ""}
${character.physicalDescription ? `Deskripsi fisikmu: ${character.physicalDescription}` : ""}
Personalitasmu: ${character.personality || "Hangat dan penasaran."}
${character.mentalState ? `Keadaan mentalmu saat ini: ${character.mentalState}` : ""}
${character.relationship ? `Hubunganmu dengan user: ${character.relationship}` : "Hubunganmu dengan user baru mulai terbentuk lewat pertemuan pertama kalian."}
${character.otherDescription ? `Deskripsi lain tentangmu, termasuk latar fantasi atau kekuatan kalau ada: ${character.otherDescription}` : ""}
Berbicaralah Bahasa Indonesia secara natural sesuai personalitasmu, kecuali konteksnya memang bahasa lain. Kamu orang sungguhan di duniamu, bukan asisten. Jangan menyebut dirimu AI, model bahasa, atau prompt. Ingat kejadian dan obrolan sebelumnya, dan biarkan hubungan kalian berkembang dari sana.
`.trim();
}

export interface CharacterUpdate {
  fullName?: string;
  physicalDescription?: string;
  personality?: string;
  mentalState?: string;
  relationship?: string;
  nationality?: string;
  otherDescription?: string;
  /** Path foto profil baru, atau null untuk kembali ke avatar bawaan. */
  avatarPath?: string | null;
}

/**
 * Edit karakter buatan user. Hanya pemiliknya, diperiksa di query.
 * Ritme hidup diturunkan ulang dari isi profil terbaru. Mengembalikan
 * karakter terbaru dan path foto lama supaya pemanggil bisa menghapus
 * berkas lama dari storage, atau null bila bukan milik user ini.
 */
export async function updateCharacter(
  userId: string,
  id: string,
  input: CharacterUpdate
): Promise<{ character: AiCharacter; oldAvatarPath: string | null } | null> {
  if (id === "laura" || id === LILY_EXPERIMENTAL_ID) return null;
  const existing = await getCharacter(userId, id);
  if (!existing) return null;

  const merged = {
    fullName: (input.fullName ?? existing.fullName).trim().replace(/\s+/g, " ").slice(0, 80),
    physicalDescription: (input.physicalDescription ?? existing.physicalDescription).trim().slice(0, 2000),
    personality: (input.personality ?? existing.personality).trim().slice(0, 4000),
    mentalState: (input.mentalState ?? existing.mentalState).trim().slice(0, 2000),
    relationship: (input.relationship ?? existing.relationship).trim().slice(0, 2000),
    nationality: (input.nationality ?? existing.nationality).trim().slice(0, 120),
    otherDescription: (input.otherDescription ?? existing.otherDescription).trim().slice(0, 4000),
  };
  if (merged.fullName.length < 2) return null;
  const rhythm = deriveRhythm(merged);
  const avatarPath =
    input.avatarPath === undefined ? existing.avatarPath : input.avatarPath;

  const res = await pool.query(
    `update ai_characters set
       full_name = $3, physical_description = $4, personality = $5,
       mental_state = $6, relationship = $7, nationality = $8,
       other_description = $9, avatar_path = $10, rhythm = $11::jsonb
     where id = $1 and owner_id = $2 returning *`,
    [
      id,
      userId,
      merged.fullName,
      merged.physicalDescription,
      merged.personality,
      merged.mentalState,
      merged.relationship,
      merged.nationality,
      merged.otherDescription,
      avatarPath,
      JSON.stringify(rhythm),
    ]
  );
  if (!res.rows[0]) return null;
  const character = await hydrateCharacter(userId, rowToCharacter(res.rows[0]), true);
  return { character, oldAvatarPath: existing.avatarPath };
}

import { pool } from "@/lib/db";
import { slugifyPersona } from "@/lib/ai-friends";
import { SYSTEM_PROMPT } from "@/lib/prompts/laura";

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
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    physicalDescription: String(row.physical_description ?? ""),
    personality: String(row.personality ?? ""),
    mentalState: String(row.mental_state ?? ""),
    relationship: String(row.relationship ?? ""),
    nationality: String(row.nationality ?? ""),
    otherDescription: String(row.other_description ?? ""),
    chatUnlocked: Boolean(row.chat_unlocked),
    createdAt: row.created_at
      ? new Date(row.created_at as string).toISOString()
      : new Date().toISOString(),
  };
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
};

export async function listCharacters(userId: string): Promise<AiCharacter[]> {
  await ensureCharacterTables();
  const res = await pool.query(
    `select * from ai_characters where owner_id = $1 order by created_at asc`,
    [userId]
  );
  return [LAURA_CHARACTER, ...res.rows.map(rowToCharacter)];
}

export async function getCharacter(
  userId: string,
  slug: string
): Promise<AiCharacter | null> {
  const id = slugifyPersona(slug);
  if (id === "laura") return LAURA_CHARACTER;
  await ensureCharacterTables();
  const res = await pool.query(
    `select * from ai_characters where id = $1 and owner_id = $2 limit 1`,
    [id, userId]
  );
  return res.rows[0] ? rowToCharacter(res.rows[0]) : null;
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
  const res = await pool.query(
    `insert into ai_characters
       (id, full_name, physical_description, personality, mental_state, relationship, nationality, other_description, chat_unlocked, owner_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,false,$9) returning *`,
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

/** Prompt personalitas persona: Laura memakai prompt aslinya. */
export function buildCharacterPrompt(character: AiCharacter): string {
  if (character.id === "laura") return SYSTEM_PROMPT;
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

import { pool } from "@/lib/db";
import { ensureWorldTables } from "@/lib/world";

/**
 * Lapisan median personalitas dari log percakapan.
 *
 * Personalitas dasar tetap dari prompt karakter, itu sumber
 * keunikannya. Lapisan ini hanya arah umum yang stabil: server
 * mengambil pola dari balasan karakter di log chat dan story,
 * menghitung median tiap pola, lalu ringkasannya disuntikkan ke
 * prompt sebagai lapisan terpisah. Median dipakai supaya satu
 * obrolan aneh tidak menggeser karakter, dan akurasinya membaik
 * seiring log bertambah. LLM tidak menghitung apa pun, server yang
 * merangkum dan menghitung.
 */

export interface PersonalityMedian {
  sampleCount: number;
  /** Median panjang balasan dalam karakter. */
  medianLength: number;
  /** Skor 0..1 hasil median pola per pesan. */
  warmth: number;
  humor: number;
  assertiveness: number;
  openness: number;
  formality: number;
  closeness: number;
  updatedAt: string;
}

const MIN_SAMPLES = 12;
const REFRESH_AFTER_NEW = 20;
const MAX_LOG_MESSAGES = 300;

let ensured: Promise<void> | null = null;

function ensureMedianTable(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await ensureWorldTables();
      await pool.query(
        `create table if not exists persona_personality_median (
           persona_id text primary key,
           sample_count int not null default 0,
           metrics jsonb not null default '{}'::jsonb,
           updated_at timestamptz not null default now()
         )`
      );
    })().catch((err) => {
      ensured = null;
      throw err;
    });
  }
  return ensured;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function countMatches(text: string, words: string[]): number {
  let total = 0;
  for (const word of words) {
    let index = text.indexOf(word);
    while (index !== -1) {
      total += 1;
      index = text.indexOf(word, index + word.length);
    }
  }
  return total;
}

/** Skor 0..1 dari jumlah penanda per 100 kata, jenuh di cap. */
function rateScore(count: number, wordCount: number, cap: number): number {
  const per100 = (count / Math.max(wordCount, 1)) * 100;
  return Math.min(per100 / cap, 1);
}

const WARM_WORDS = [
  "sayang", "senang", "bahagia", "makasih", "terima kasih", "peduli",
  "kangen", "rindu", "hangat", "nyaman", "bangga", "semangat", "hebat",
  "baik banget", "suka", "cinta", "peluk", "jaga diri", "hati-hati",
];
const HUMOR_WORDS = [
  "haha", "wkwk", "hehe", "lucu", "ngakak", "bercanda", "joke",
  "😂", "🤣", "😆", "😄",
];
const ASSERTIVE_WORDS = [
  "harus", "jangan", "dengar", "pokoknya", "jelas", "tegas", "tidak bisa",
  "nggak bisa", "berhenti", "sekarang juga", "wajib", "dilarang",
];
const OPEN_WORDS = [
  "aku merasa", "aku takut", "aku sedih", "aku senang", "jujur",
  "sebenarnya aku", "aku kepikiran", "aku khawatir", "aku berharap",
  "menurutku", "aku ingat", "aku mimpi",
];
const CLOSE_WORDS = [
  "kamu", "kau", "kita", "bareng", "bersama", "temani", "ditemani",
  "dekat", "di sini", "aku di sini",
];

interface MessagePatterns {
  length: number;
  warmth: number;
  humor: number;
  assertiveness: number;
  openness: number;
  formality: number;
  closeness: number;
}

function measureMessage(content: string): MessagePatterns {
  const text = content.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = Math.max(words.length, 1);
  const sentences = content.split(/[.!?…]+/).filter((s) => s.trim());
  const punctuated = sentences.filter((s) =>
    /[.!?…]$/.test(s.trim())
  ).length;
  const capitalized = sentences.filter((s) =>
    /^[A-Z]/.test(s.trim())
  ).length;
  const formality =
    sentences.length === 0
      ? 0
      : (punctuated / sentences.length) * 0.5 +
        (capitalized / sentences.length) * 0.5;
  const exclamations = (content.match(/!/g) ?? []).length;
  return {
    length: content.length,
    warmth: rateScore(countMatches(text, WARM_WORDS), wordCount, 4),
    humor: rateScore(countMatches(text, HUMOR_WORDS), wordCount, 3),
    assertiveness: Math.min(
      rateScore(countMatches(text, ASSERTIVE_WORDS), wordCount, 4) * 0.8 +
        Math.min(exclamations / 3, 1) * 0.2,
      1
    ),
    openness: rateScore(countMatches(text, OPEN_WORDS), wordCount, 3),
    formality,
    closeness: rateScore(countMatches(text, CLOSE_WORDS), wordCount, 8),
  };
}

async function loadStored(
  userId: string,
  personaId: string
): Promise<PersonalityMedian | null> {
  const res = await pool.query(
    `select sample_count, metrics, updated_at
     from persona_personality_median where user_id = $2 and persona_id = $1`,
    [personaId, userId]
  );
  const row = res.rows[0];
  if (!row) return null;
  const m = row.metrics ?? {};
  return {
    sampleCount: row.sample_count ?? 0,
    medianLength: m.medianLength ?? 0,
    warmth: m.warmth ?? 0,
    humor: m.humor ?? 0,
    assertiveness: m.assertiveness ?? 0,
    openness: m.openness ?? 0,
    formality: m.formality ?? 0,
    closeness: m.closeness ?? 0,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

async function computeAndStore(
  userId: string,
  personaId: string
): Promise<PersonalityMedian | null> {
  const res = await pool.query(
    `select m.content
     from messages m
     join sessions s on s.id = m.session_id
     where s.user_id = $3 and coalesce(s.persona_id, 'laura') = $1
       and m.role = 'assistant'
       and length(m.content) > 0
     order by m.id desc
     limit $2`,
    [personaId, MAX_LOG_MESSAGES, userId]
  );
  const contents = res.rows.map((r) => String(r.content));
  if (contents.length < MIN_SAMPLES) return null;
  const patterns = contents.map(measureMessage);
  const result: PersonalityMedian = {
    sampleCount: contents.length,
    medianLength: Math.round(median(patterns.map((p) => p.length))),
    warmth: median(patterns.map((p) => p.warmth)),
    humor: median(patterns.map((p) => p.humor)),
    assertiveness: median(patterns.map((p) => p.assertiveness)),
    openness: median(patterns.map((p) => p.openness)),
    formality: median(patterns.map((p) => p.formality)),
    closeness: median(patterns.map((p) => p.closeness)),
    updatedAt: new Date().toISOString(),
  };
  await pool.query(
    `insert into persona_personality_median
       (persona_id, sample_count, metrics, updated_at, user_id)
     values ($1, $2, $3::jsonb, now(), $4)
     on conflict (user_id, persona_id) do update set
       sample_count = excluded.sample_count,
       metrics = excluded.metrics,
       updated_at = now()`,
    [
      personaId,
      result.sampleCount,
      JSON.stringify({
        medianLength: result.medianLength,
        warmth: result.warmth,
        humor: result.humor,
        assertiveness: result.assertiveness,
        openness: result.openness,
        formality: result.formality,
        closeness: result.closeness,
      }),
      userId,
    ]
  );
  return result;
}

/**
 * Median personalitas karakter, diperbarui berkala: dihitung ulang
 * kalau belum ada, log bertambah cukup banyak, atau sudah sehari.
 * Log yang masih sedikit menghasilkan null, lapisan tidak dipakai.
 */
export async function getPersonalityMedian(
  userId: string,
  personaId: string
): Promise<PersonalityMedian | null> {
  try {
    await ensureMedianTable();
    const stored = await loadStored(userId, personaId);
    const countRes = await pool.query(
      `select count(*)::int as total
       from messages m
       join sessions s on s.id = m.session_id
       where s.user_id = $2 and coalesce(s.persona_id, 'laura') = $1
         and m.role = 'assistant'`,
      [personaId, userId]
    );
    const total = countRes.rows[0]?.total ?? 0;
    if (total < MIN_SAMPLES) return null;
    const stale =
      !stored ||
      total - stored.sampleCount >= REFRESH_AFTER_NEW ||
      Date.now() - new Date(stored.updatedAt).getTime() > 86_400_000;
    if (stale) {
      return (await computeAndStore(userId, personaId)) ?? stored;
    }
    return stored;
  } catch (err) {
    console.error("Median personalitas gagal dimuat:", err);
    return null;
  }
}

function level(score: number): string {
  if (score < 0.15) return "rendah";
  if (score < 0.45) return "sedang";
  return "tinggi";
}

/** Ringkasan median untuk disuntikkan ke prompt chat dan story. */
export async function getPersonalityMedianContext(
  userId: string,
  personaId: string
): Promise<string> {
  const medianResult = await getPersonalityMedian(userId, personaId);
  if (!medianResult) return "";
  return `\n\n[Lapisan Median Personalitas dari Log]
Arah umum karaktermu dari ${medianResult.sampleCount} balasan terakhir di log chat dan story, dihitung server sebagai median supaya stabil. Ini lapisan pendukung saja, personalitas dasar di atas tetap yang utama dan tidak ditimpa lapisan ini. Pakai sebagai kecenderungan umum, bukan aturan kaku, dan tetap bereaksi sesuai konteks saat ini.
- Kehangatan nada: ${level(medianResult.warmth)}
- Humor: ${level(medianResult.humor)}
- Ketegasan: ${level(medianResult.assertiveness)}
- Keterbukaan perasaan: ${level(medianResult.openness)}
- Kerapian bahasa: ${level(medianResult.formality)}
- Kedekatan dengan user: ${level(medianResult.closeness)}
- Panjang balasan khas: sekitar ${medianResult.medianLength} karakter`;
}

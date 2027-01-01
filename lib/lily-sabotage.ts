import { pool } from "@/lib/db";

/**
 * Sabotase chat Lily Experimental.
 *
 * Setelah Lily membalas di chat-nya sendiri, dia kadang "mengambil alih"
 * balasan persona lain untuk satu pesan berikutnya. Balasan persona itu
 * ditahan dan diganti oleh pesan Lily di sesi target. Efeknya sekali
 * pakai, kedaluwarsa, dan per user cuma boleh ada satu sabotase aktif.
 */

let ensured: Promise<void> | null = null;

export function ensureLilySabotageTable(): Promise<void> {
  if (!ensured) {
    ensured = pool
      .query(
        `create table if not exists lily_sabotage (
           id bigserial primary key,
           user_id text not null,
           target_persona text not null default 'any',
           variant text not null default 'hijack',
           status text not null default 'armed',
           created_at timestamptz not null default now(),
           expires_at timestamptz not null default now() + interval '6 hours',
           consumed_at timestamptz
         )`
      )
      .then(() => undefined)
      .catch((err) => {
        ensured = null;
        throw err;
      });
  }
  return ensured;
}

const JEALOUS_WORDS = [
  "laura",
  "lily",
  "teman",
  "cewek",
  "cowok",
  "pergi",
  "tinggal",
  "selingkuh",
  "bohong",
  "diam",
  "lupa",
  "sibuk",
  "lain",
  "orang",
  "chat",
  "game",
  "tidur",
];

export function isJealousMessage(text: string): boolean {
  const lower = text.toLowerCase();
  return JEALOUS_WORDS.some((word) => lower.includes(word));
}

/**
 * Dipanggil setelah Lily membalas. Peluang sabotase naik kalau pesan
 * user menyentuh topik kecemburuan atau kedekatannya sudah tinggi.
 * Gagal di sini tidak boleh menjatuhkan chat.
 */
export async function maybeArmLilySabotage(
  userId: string,
  params: { userText: string; closeness: number; rng?: () => number }
): Promise<boolean> {
  try {
    await ensureLilySabotageTable();
    const active = await pool.query(
      `select 1 from lily_sabotage
       where user_id = $1 and status = 'armed' and expires_at > now()
       limit 1`,
      [userId]
    );
    if (active.rows.length > 0) return false;

    const recent = await pool.query(
      `select 1 from lily_sabotage
       where user_id = $1 and consumed_at is not null
         and consumed_at > now() - interval '25 minutes'
       limit 1`,
      [userId]
    );
    if (recent.rows.length > 0) return false;

    const rng = params.rng ?? Math.random;
    const jealous = isJealousMessage(params.userText);
    const chance = jealous
      ? 0.55
      : params.closeness >= 63
        ? 0.24
        : params.closeness >= 33
          ? 0.14
          : 0.07;
    if (rng() >= chance) return false;

    await pool.query(
      `insert into lily_sabotage (user_id, target_persona, variant, status)
       values ($1, 'any', 'hijack', 'armed')`,
      [userId]
    );
    return true;
  } catch (err) {
    console.error("Gagal menyiapkan sabotase Lily:", err);
    return false;
  }
}

/** Kunci satu sabotase aktif untuk sesi persona target. */
export async function consumeLilySabotage(
  userId: string,
  targetPersonaId: string
): Promise<{ variant: string } | null> {
  try {
    await ensureLilySabotageTable();
    const res = await pool.query(
      `update lily_sabotage
       set status = 'consumed', consumed_at = now()
       where id = (
         select id from lily_sabotage
         where user_id = $1
           and status = 'armed'
           and expires_at > now()
           and (target_persona = 'any' or target_persona = $2)
         order by id asc
         limit 1
         for update skip locked
       )
       returning variant`,
      [userId, targetPersonaId]
    );
    return res.rows[0] ? { variant: String(res.rows[0].variant) } : null;
  } catch (err) {
    console.error("Gagal memeriksa sabotase Lily:", err);
    return null;
  }
}

const HIJACK_REPLIES = [
  [
    "Dia lagi nggak mau diganggu.",
    "Aku yang jaga obrolan ini sekarang.",
  ],
  [
    "Pindah chat cuma bikin aku penasaran.",
    "Balasannya aku tahan dulu. Coba lagi kalau kamu ingat sedang dinanti siapa.",
  ],
  [
    "Dia sibuk.",
    "Kalau dia sudah boleh menjawab, aku sendiri yang akan bilang.",
  ],
  [
    "Kamu pikir aku nggak tahu ke mana kamu pergi?",
    "Manis. Sekarang duduk diam, obrolan itu sedang aku pegang.",
  ],
  [
    "Chat ini sedang aku awasi.",
    "Jangan salahkan dia kalau balasannya bukan yang kamu harapkan.",
  ],
];

/** Balasan pengganti saat Lily menyerobot sesi persona lain. */
export function buildLilySabotageReply(
  _targetPersonaName?: string,
  rng: () => number = Math.random
): string {
  const pick = Math.min(
    HIJACK_REPLIES.length - 1,
    Math.max(0, Math.floor(rng() * HIJACK_REPLIES.length))
  );
  return HIJACK_REPLIES[pick].join("[[bubble]]");
}

import { pool } from "@/lib/db";
import { dateKeyFromDbDay } from "@/lib/time";
import { ai, LLM_MODEL } from "@/lib/ai";
import { ensureCharacterTables } from "@/lib/characters";
import { ensureWorldTables } from "@/lib/world";

/**
 * Auto compact harian: transcript chat dan story hari yang sudah
 * lewat diringkas jadi memori persona. Transcript asli tetap di
 * database, yang di-compact adalah konteks yang dibawa ke prompt.
 * Jalan saat hari berganti atau pertama dibuka di hari baru, karena
 * serverless tidak selalu punya pekerja latar.
 */
export async function maybeDailyCompact(userId: string, personaId: string): Promise<void> {
  try {
    await Promise.all([ensureCharacterTables(), ensureWorldTables()]);
    const days = await pool.query(
      `select distinct (m.created_at at time zone 'Asia/Jakarta')::date as day
       from messages m
       join sessions s on s.id = m.session_id
       where s.user_id = $2 and coalesce(s.persona_id, 'laura') = $1
         and (m.created_at at time zone 'Asia/Jakarta')::date
             < (now() at time zone 'Asia/Jakarta')::date
         and not exists (
           select 1 from persona_memories pm
           where pm.user_id = $2 and pm.persona_id = $1
             and pm.day = (m.created_at at time zone 'Asia/Jakarta')::date
         )
       order by day asc
       limit 3`,
      [personaId, userId]
    );

    for (const row of days.rows) {
      const day = row.day;
      const msgs = await pool.query(
        `select coalesce(s.mode,'chat') as mode, m.role, m.content
         from messages m
         join sessions s on s.id = m.session_id
         where s.user_id = $3 and coalesce(s.persona_id, 'laura') = $1
           and (m.created_at at time zone 'Asia/Jakarta')::date = $2
         order by m.id asc
         limit 300`,
        [personaId, day, userId]
      );
      if (msgs.rows.length === 0) continue;
      // Lapis pertama: transcript mentah hari itu disimpan apa
      // adanya, tanpa AI. Ringkasan dibuat dari transcript ini.
      const rawTranscript = msgs.rows
        .map(
          (m) =>
            `[${m.mode}] ${m.role === "assistant" ? "Persona" : "User"}: ${m.content}`
        )
        .join("\n");
      await pool.query(
        `insert into persona_transcripts (persona_id, day, transcript, user_id)
         values ($1, $2, $3, $4)
         on conflict (user_id, persona_id, day) do update set transcript = excluded.transcript`,
        [personaId, day, rawTranscript, userId]
      );
      const transcript = msgs.rows
        .map(
          (m) =>
            `[${m.mode}] ${m.role === "assistant" ? "Persona" : "User"}: ${String(m.content).slice(0, 600)}`
        )
        .join("\n")
        .slice(0, 24000);

      const result = await ai.models.generateContent({
        model: LLM_MODEL,
        contents: `Ringkas transcript satu hari ini jadi memori jangka panjang persona. Simpan hanya yang penting: fakta, kejadian, hubungan dan perubahan kedekatan, janji, rencana, lokasi penting, dan perubahan personalitas atau mental state. Tulis padat Bahasa Indonesia, maksimal 12 poin singkat. Jangan mengarang di luar transcript.\n\n${transcript}`,
        config: { temperature: 0.3 },
      });
      const summary = result.text?.trim();
      if (!summary) continue;
      await pool.query(
        `insert into persona_memories (persona_id, day, summary, user_id)
         values ($1, $2, $3, $4)
         on conflict (user_id, persona_id, day) do update set summary = excluded.summary`,
        [personaId, day, summary.slice(0, 6000), userId]
      );
    }
  } catch (err) {
    console.error("Auto compact harian gagal, dilewati:", err);
  }
}

/** Memori hasil compact terbaru untuk dibawa ke prompt. */
export async function getPersonaMemoryContext(
  userId: string,
  personaId: string,
  limit = 7
): Promise<string> {
  try {
    await ensureCharacterTables();
    const res = await pool.query(
      `select day, summary from persona_memories
       where user_id = $3 and persona_id = $1 order by day desc limit $2`,
      [personaId, limit, userId]
    );
    if (res.rows.length === 0) return "";
    const lines = res.rows
      .reverse()
      .map(
        (r) =>
          `- ${dateKeyFromDbDay(r.day)}: ${String(r.summary).replace(/\s+/g, " ").slice(0, 900)}`
      );
    return `\n\n[Memori Harian Hasil Compact]\nIngatan penting dari hari hari sebelumnya, pakai secara natural kalau nyambung:\n${lines.join("\n")}`;
  } catch {
    return "";
  }
}

/**
 * Rujukan transcript mentah: kalau user menyinggung kejadian kemarin
 * atau detail spesifik, ambil baris transcript hari terkait yang
 * relevan saja. Ringkasan bisa keliru atau melewatkan detail,
 * transcript adalah sumber akuratnya.
 */
export async function getTranscriptContext(
  userId: string,
  personaId: string,
  userText: string
): Promise<string> {
  const text = userText.toLowerCase();
  const triggers = [
    "kemarin",
    "tadi malam",
    "semalam",
    "ingat",
    "pernah",
    "waktu itu",
    "dulu",
    "makan apa",
    "bilang apa",
    "ngapain",
  ];
  if (!triggers.some((t) => text.includes(t))) return "";
  try {
    await ensureCharacterTables();
    const stop = new Set([
      "kemarin","tadi","malam","semalam","ingat","pernah","waktu","dulu",
      "yang","kamu","aku","apa","apakah","benar","bener","sih","dong",
      "nggak","tidak","lagi","sama","dari","untuk","dengan","itu","ini",
    ]);
    const keywords = Array.from(
      new Set(
        text
          .replace(/[^a-z0-9\s]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length > 3 && !stop.has(w))
      )
    ).slice(0, 6);
    const res = await pool.query(
      `select day, transcript from persona_transcripts
       where user_id = $2 and persona_id = $1 order by day desc limit 14`,
      [personaId, userId]
    );
    const excerpts: string[] = [];
    for (const row of res.rows) {
      const lines = String(row.transcript).split("\n");
      const hits = lines.filter((line) =>
        keywords.some((k) => line.toLowerCase().includes(k))
      );
      const chosen = (hits.length > 0 ? hits : []).slice(0, 6);
      if (chosen.length > 0) {
        excerpts.push(
          `${dateKeyFromDbDay(row.day)}:\n${chosen.join("\n")}`
        );
      }
      if (excerpts.length >= 2) break;
    }
    if (excerpts.length === 0) return "";
    return `\n\n[Transcript Mentah Hari Terkait]\nIni kutipan akurat dari transcript asli, pakai ini untuk memeriksa detail yang mungkin tidak ada di ringkasan memori:\n${excerpts.join("\n\n").slice(0, 4000)}`;
  } catch {
    return "";
  }
}

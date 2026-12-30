import { ai, LLM_MODEL } from "@/lib/ai";
import { pool } from "@/lib/db";
import {
  INTERNAL_JOKE_CATEGORY,
  sanitizeExtractedMemories,
  shouldExtractMemory,
} from "@/lib/memory-policy";

export async function extractAndSaveUserMemories(userId: string, params: {
  userText: string;
  assistantReply: string;
}): Promise<void> {
  const trimmed = params.userText.trim();
  if (!shouldExtractMemory(trimmed)) return;

  try {
    const prompt = `Ekstrak fakta personal baru/stabil tentang user dari percakapan ini (hobi, rencana, preferensi, kondisi kerja/kuliah, tokoh/game favorit). Jangan simpan sapaan kosong atau emosi sesaat.

Selain fakta, kamu boleh menyimpan PALING BANYAK SATU internal joke: lelucon, julukan, atau momen lucu yang jelas-jelas hanya dipahami user dan Laura dan berpotensi diungkit lagi berminggu-minggu kemudian. Simpan hanya yang benar-benar khas dan punya frasa/kode yang bisa jadi callback; jangan simpan tawa generik, candaan sekali lewat, atau setiap banter. Untuk internal joke gunakan category "${INTERNAL_JOKE_CATEGORY}", key slug pendek yang stabil (mis. "julukan-sugeng-rahayu"), dan content ringkas berisi frasa/momennya plus konteks pemicunya. Kalau ragu, jangan simpan. Fakta personal tetap prioritas kalau harus memilih.

Balas HANYA JSON array maksimal 3 item: [{"category":"...","key":"...","content":"..."}]. Kalau tidak ada, balas [].

User: ${trimmed}
Laura: ${params.assistantReply.slice(0, 500)}`;

    const res = await ai.models.generateContent({
      model: LLM_MODEL,
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    });

    const raw = res.text?.trim();
    if (!raw) return;

    const parsed: unknown = JSON.parse(raw);
    // Batas jumlah, normalisasi kategori internal joke, slug key, dan
    // dedupe ditegakkan di sanitizeExtractedMemories, bukan hanya
    // diminta lewat prompt.
    const memories = sanitizeExtractedMemories(parsed);

    for (const { category, key, content } of memories) {
      await pool.query(
        `insert into user_memories (category, key, content, updated_at, user_id)
         values ($1, $2, $3, now(), $4)
         on conflict (user_id, category, key)
         do update set content = excluded.content, updated_at = now()`,
        [category, key, content, userId]
      );
    }
  } catch (err) {
    console.error("Memory extraction skipped/failed:", err);
  }
}

/**
 * Kapan ekstraksi memori layak memanggil Gemini, dan bagaimana hasil
 * ekstraksinya dibersihkan sebelum disimpan.
 *
 * Versi lama memanggil model di hampir setiap pesan >= 8 karakter,
 * termasuk "wkwk iya" dan sapaan kosong. Sekarang hanya pesan yang
 * cukup panjang atau mengandung sinyal personal yang diekstrak.
 *
 * Internal jokes (lelucon/momen lucu yang cuma dipahami user dan
 * Laura) disimpan sebagai kategori memori khusus `internal_joke` di
 * tabel user_memories yang sama, tanpa tabel baru. Supaya tidak
 * membanjiri memori penting: ekstraksi paling banyak menyimpan satu
 * internal joke per giliran, dan yang masuk prompt dibatasi jumlahnya
 * (lihat lib/context.ts). Dedupe mengikuti upsert (category, key)
 * yang sudah ada, dengan key berbentuk slug yang stabil.
 */

const PERSONAL_SIGNALS = [
  "aku", "saya", "namaku", "tinggal", "kerja", "kuliah", "sekolah",
  "suka", "hobi", "keluarga", "ibu", "ayah", "kakak", "adik",
  "rencana", "pengen", "ingin", "mimpi", "favorit", "biasanya",
  "setiap hari", "allergi", "alergi", "takut", "benci",
];

/**
 * Frasa yang menandakan momen candaan bersama yang layak diingat,
 * walau pesannya pendek. Sengaja sempit: tawa generik ("wkwk") tidak
 * termasuk, supaya ekstraksi tidak terpanggil di setiap candaan.
 */
const INTERNAL_JOKE_SIGNALS = [
  "internal joke",
  "lelucon kita",
  "candaan kita",
  "jokes kita",
  "kode kita",
  "julukan buat",
  "julukanmu buat",
];

export function shouldExtractMemory(userText: string): boolean {
  const text = userText.trim().toLowerCase();
  if (INTERNAL_JOKE_SIGNALS.some((w) => text.includes(w))) return true;
  if (text.length < 20) return false;
  if (text.length >= 80) return true;
  return PERSONAL_SIGNALS.some((w) => text.includes(w));
}

export const INTERNAL_JOKE_CATEGORY = "internal_joke";
/** Maksimal internal joke yang disimpan dari satu giliran ekstraksi. */
export const MAX_INTERNAL_JOKES_PER_EXTRACTION = 1;
/** Maksimal internal joke yang ikut masuk prompt, di luar memori biasa. */
export const MAX_INTERNAL_JOKES_IN_PROMPT = 5;
/** Maksimal total item memori dari satu giliran ekstraksi. */
export const MAX_MEMORIES_PER_EXTRACTION = 3;

const INTERNAL_JOKE_ALIASES = new Set([
  "internal_joke",
  "internal_jokes",
  "lelucon_internal",
  "candaan_internal",
  "inside_joke",
]);

export type ExtractedMemory = {
  category: string;
  key: string;
  content: string;
};

function slugifyKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/**
 * Bersihkan keluaran model sebelum disimpan: kategori internal joke
 * dinormalkan ke satu nama, key-nya dijadikan slug stabil untuk
 * upsert, duplikat dalam satu batch dibuang, dan batas jumlah
 * ditegakkan di kode (bukan hanya diminta di prompt).
 */
export function sanitizeExtractedMemories(
  items: unknown
): ExtractedMemory[] {
  if (!Array.isArray(items)) return [];

  const result: ExtractedMemory[] = [];
  const seen = new Set<string>();
  let jokeCount = 0;

  for (const item of items) {
    if (result.length >= MAX_MEMORIES_PER_EXTRACTION) break;
    if (
      typeof item?.category !== "string" ||
      typeof item?.key !== "string" ||
      typeof item?.content !== "string"
    ) {
      continue;
    }

    const rawCategory = item.category
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_")
      .slice(0, 40);
    const isJoke = INTERNAL_JOKE_ALIASES.has(rawCategory);
    if (isJoke && jokeCount >= MAX_INTERNAL_JOKES_PER_EXTRACTION) continue;

    const category = isJoke ? INTERNAL_JOKE_CATEGORY : rawCategory;
    const key = isJoke
      ? slugifyKey(item.key)
      : item.key.trim().slice(0, 60);
    // Internal joke harus ringkas: frasa/momen + konteks pemicunya,
    // bukan transkrip. Memori biasa batasnya seperti sebelumnya.
    const content = item.content.trim().slice(0, isJoke ? 220 : 300);
    if (!category || !key || !content) continue;

    const dedupeKey = `${category}\u0000${key}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    if (isJoke) jokeCount += 1;
    result.push({ category, key, content });
  }

  return result;
}

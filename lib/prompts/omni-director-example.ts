import "server-only";

/**
 * Contoh format slot Omni Director (server side).
 *
 * File prompt aslinya, `lib/prompts/omni-director.ts`, sengaja tidak
 * ikut ke repository dan sudah masuk .gitignore. Route story
 * (`app/api/story/route.ts`) mengimpor `OMNI_DIRECTOR_PROMPT` dari
 * file tersebut, jadi setelah clone repo ini kamu perlu membuat
 * file itu sendiri sebelum build atau menjalankan Story Mode:
 *
 *   cp lib/prompts/omni-director-example.ts lib/prompts/omni-director.ts
 *
 * Lalu ganti isi string di bawah dengan prompt Omni Director
 * versimu sendiri. Jaga file itu tetap server side: jangan impor
 * dari komponen client, jangan tampilkan isinya di API response.
 *
 * Struktur yang diharapkan route story:
 * - Satu ekspor bernama OMNI_DIRECTOR_PROMPT bertipe string.
 * - Isinya instruksi narrator atau director untuk Story Mode:
 *   membuka adegan, menetapkan tempat pertemuan, menjaga
 *   konsistensi dunia dan karakter, dan tidak memainkan
 *   karakter user (MC).
 */
export const OMNI_DIRECTOR_PROMPT = `
Kamu adalah narrator Story Mode. Buka adegan dan tetapkan di mana
karakter dan user bertemu, jaga konsistensi tempat, waktu, dan
personalitas karakter. Jangan menulis tindakan, dialog, pikiran,
atau keputusan user.
`.trim();

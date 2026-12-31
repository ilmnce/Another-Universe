/**
 * Label mood untuk UI. Mood sebenarnya sekarang per persona, lihat
 * lib/persona-state.ts: tiap karakter punya rentang, ayunan, dan
 * label khasnya sendiri. File ini menjaga kompatibilitas label lama
 * dan label kunci arketipe, untuk tampilan yang belum menerima
 * label jadi dari server.
 */

import { moodProfileForArchetype, type MoodArchetype } from "@/lib/persona-state";

export function computeAutoMood(hoursSinceUser: number, hourWib: number): string {
  if (hourWib >= 0 && hourWib < 5)
    return "agak ngantuk dan heran kenapa kamu masih melek";
  if (hoursSinceUser >= 24)
    return "sedikit jutek dan gengsi karena lama nggak ada kabar";
  if (hoursSinceUser >= 12)
    return "agak penasaran tapi tetap jaga jarak santai";
  if (hourWib >= 21) return "lebih rileks dan sedikit lembut";
  return "netral, santai, tetap sedikit gengsi";
}

export function buildMoodContext(mood: string): string {
  return `[Suasana Hati Saat Ini]\n- Mood sekarang: ${mood}. Biarkan ini memengaruhi nada bicaramu secara tipis saja, jangan disebutkan secara eksplisit.`;
}

const MOOD_LABELS: Record<string, string> = {
  tsundere_guarded: "Jaga jarak",
  tsundere_warming: "Mulai cair",
  tsundere_attentive: "Diam-diam perhatian",
  tsundere_fond: "Mulai lembut",
  tsundere_sulky: "Ngambek tipis",
};

const ARCHETYPES: MoodArchetype[] = [
  "volatile",
  "guarded",
  "warm",
  "cold",
  "anxious",
  "melancholic",
  "cheerful",
  "stable",
];

/** Label mood yang enak dibaca manusia, untuk UI. */
export function formatMoodLabel(mood: string): string {
  if (MOOD_LABELS[mood]) return MOOD_LABELS[mood];
  const match = mood.match(/^([a-z]+)_([0-6])$/);
  if (match && ARCHETYPES.includes(match[1] as MoodArchetype)) {
    const profile = moodProfileForArchetype(match[1] as MoodArchetype);
    return profile.labels[Number(match[2])] ?? mood;
  }
  return mood;
}

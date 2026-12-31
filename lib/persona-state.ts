/**
 * Mood per persona dan relationship satu sumbu kedekatan.
 *
 * Mood bukan label generik yang sama untuk semua karakter. Tiap
 * persona punya profil mood yang diturunkan dari personalitas,
 * keadaan mental, dan deskripsi lain: titik tengah khasnya, rentang
 * yang bisa dicapai, seberapa liar ayunannya, seberapa cepat berubah,
 * dan label label khasnya. Karakter stabil seperti Laura rentangnya
 * sempit dan labelnya tenang. Karakter seperti Lily yang mentalnya
 * membuatnya aktif malam dan moodnya aneh mendapat rentang jauh
 * lebih lebar, ayunan lebih liar, dan label yang memang aneh.
 *
 * Relationship hanya satu sumbu: kedekatan dengan karakter, dari
 * Musuh sampai Sangat dekat. Bukan dimensi banyak banyak. Label
 * bertingkatnya disesuaikan sedikit dengan persona, tapi sumbunya
 * tetap satu dan mudah dibaca.
 *
 * Penangkalan kondisi ekstrem berlaku di dua duanya:
 * - perubahan per giliran dibatasi, satu pesan tidak membalik mood
 *   total dan tidak melompatkan kedekatan antar label jauh;
 * - perubahan kedekatan per hari dibatasi, jadi spam pesan manis
 *   atau kasar dalam sehari tidak bisa memfarming label;
 * - naik makin susah di tingkat tinggi, turun karena kasar atau
 *   melanggar batasan lebih terasa tapi tetap dibatasi;
 * - mood selalu tertarik kembali ke titik tengah khas persona
 *   seiring waktu, kedekatan meluruh sangat pelan ke titik awalnya
 *   bila lama tidak ada interaksi.
 *
 * File ini murni, tidak mengimpor database, aman untuk client.
 */

import type { Chronotype } from "@/lib/rhythm";

export type MoodArchetype =
  | "volatile"
  | "guarded"
  | "warm"
  | "cold"
  | "anxious"
  | "melancholic"
  | "cheerful"
  | "stable";

export interface MoodProfile {
  archetype: MoodArchetype;
  /** Label halus profil mood, contoh "Mood liar, hidup di malam hari". */
  label: string;
  /** Titik tengah khas persona, mood tertarik kembali ke sini. */
  baseline: number;
  /** Rentang nilai mood yang bisa dicapai persona ini. */
  rangeMin: number;
  rangeMax: number;
  /** Seberapa liar ayunan moodnya, 0..1. */
  volatility: number;
  /** Kecepatan mood berubah per peristiwa, 0..1. */
  speed: number;
  /** Kekuatan tarikan kembali ke baseline per jam, 0..1. */
  returnRate: number;
  /** Energi khas persona, 0..100, ikut naik turun dengan ritme. */
  baselineEnergy: number;
  /** Label mood dari paling gelap sampai paling terang. */
  labels: string[];
}

interface ArchetypeSpec {
  label: string;
  baseline: number;
  rangeMin: number;
  rangeMax: number;
  volatility: number;
  speed: number;
  returnRate: number;
  baselineEnergy: number;
  labels: string[];
}

const ARCHETYPES: Record<MoodArchetype, ArchetypeSpec> = {
  // Lily dan sejenisnya: rentang lebar, ayunan liar, label aneh.
  volatile: {
    label: "Mood liar, sulit ditebak",
    baseline: 4,
    rangeMin: -92,
    rangeMax: 94,
    volatility: 0.92,
    speed: 0.9,
    returnRate: 0.035,
    baselineEnergy: 62,
    labels: [
      "Gelap dan meledak-ledak",
      "Gelisah, pikiran berlarian",
      "Aneh dan sulit ditebak",
      "Diam dengan cara yang aneh",
      "Hidup, tapi miring sedikit",
      "Terang dengan cara yang tidak wajar",
      "Eforia, seolah dunia ikut berputar",
    ],
  },
  // Laura: tsundere, rentang sempit menengah, label gengsi.
  guarded: {
    label: "Mood terjaga, gengsi tipis",
    baseline: 2,
    rangeMin: -46,
    rangeMax: 58,
    volatility: 0.38,
    speed: 0.45,
    returnRate: 0.09,
    baselineEnergy: 50,
    labels: [
      "Ngambek, jaga jarak",
      "Jutek, tapi memperhatikan",
      "Gengsi, belum mau cair",
      "Santai, tetap sedikit gengsi",
      "Mulai cair, gengsi menipis",
      "Diam-diam perhatian",
      "Lembut, gengsi tinggal formalitas",
    ],
  },
  warm: {
    label: "Mood hangat dan terbuka",
    baseline: 26,
    rangeMin: -38,
    rangeMax: 78,
    volatility: 0.42,
    speed: 0.55,
    returnRate: 0.1,
    baselineEnergy: 58,
    labels: [
      "Sedih dan menarik diri",
      "Murung, butuh ditemani",
      "Sedikit lesu",
      "Hangat seperti biasa",
      "Ceria dan terbuka",
      "Bahagia, gampang tertawa",
      "Berseri-seri",
    ],
  },
  cold: {
    label: "Mood dingin dan datar",
    baseline: -6,
    rangeMin: -52,
    rangeMax: 34,
    volatility: 0.22,
    speed: 0.3,
    returnRate: 0.12,
    baselineEnergy: 38,
    labels: [
      "Dingin dan menolak",
      "Tajam, tidak mau diganggu",
      "Datar, seperlunya saja",
      "Tenang tanpa ekspresi",
      "Sedikit melunak",
      "Hampir hangat, untuk ukurannya",
      "Hangat, kejadian langka",
    ],
  },
  anxious: {
    label: "Mood cemas, gampang goyah",
    baseline: -14,
    rangeMin: -78,
    rangeMax: 56,
    volatility: 0.68,
    speed: 0.7,
    returnRate: 0.05,
    baselineEnergy: 55,
    labels: [
      "Panik, pikiran kacau",
      "Cemas berat",
      "Gelisah, serba ragu",
      "Waspada, tapi bertahan",
      "Sedikit lega",
      "Tenang untuk sementara",
      "Lega dan berani",
    ],
  },
  melancholic: {
    label: "Mood melankolis, dalam dan pelan",
    baseline: -18,
    rangeMin: -72,
    rangeMax: 42,
    volatility: 0.4,
    speed: 0.35,
    returnRate: 0.06,
    baselineEnergy: 36,
    labels: [
      "Tenggelam dalam sedih",
      "Muram dan jauh",
      "Melankolis seperti biasa",
      "Hening, memikirkan banyak hal",
      "Sedikit terang di sela muram",
      "Hangat dengan cara yang pelan",
      "Damai, langka dan berharga",
    ],
  },
  cheerful: {
    label: "Mood ceria, energinya tinggi",
    baseline: 34,
    rangeMin: -30,
    rangeMax: 88,
    volatility: 0.55,
    speed: 0.65,
    returnRate: 0.11,
    baselineEnergy: 72,
    labels: [
      "Jatuh, tidak seperti biasanya",
      "Lesu, energinya hilang",
      "Sedikit redup",
      "Ceria seperti biasa",
      "Semangat dan berisik",
      "Tertawa terus",
      "Meledak-ledak bahagia",
    ],
  },
  stable: {
    label: "Mood stabil dan tenang",
    baseline: 10,
    rangeMin: -34,
    rangeMax: 52,
    volatility: 0.25,
    speed: 0.35,
    returnRate: 0.12,
    baselineEnergy: 50,
    labels: [
      "Sedang berat",
      "Kurang enak, tapi terkendali",
      "Sedikit turun",
      "Tenang seperti biasa",
      "Enak dan ringan",
      "Senang dengan tenang",
      "Bahagia dan mantap",
    ],
  },
};

const ARCHETYPE_SIGNALS: Record<MoodArchetype, string[]> = {
  volatile: [
    "tidak stabil", "nggak stabil", "gak stabil", "mood swing", "moodswing",
    "moodnya aneh", "mood aneh", "di luar nalar", "diluar nalar",
    "sulit ditebak", "tidak bisa ditebak", "nggak bisa ditebak",
    "impulsif", "meledak-ledak", "kacau", "berantakan mental",
    "mental tidak stabil", "emosi tidak stabil", "emosinya liar",
    "mood liar", "berubah-ubah", "naik turun drastis", "ekstrem",
    "aneh", "nyentrik", "eksentrik", "gila", "setengah gila",
    "pikiran ramai", "kepala ramai", "berisik di kepala",
    // Sisi gelap yang membuat kedekatan tidak terdeskripsikan label
    // umum, contoh Lily: licik, obsesif, posesif, manipulatif.
    "obsesif", "posesif", "manipulatif", "licik", "yandere",
    "psikopat", "sosiopat", "menguntit", "stalker", "sadis",
    "kejam", "berbahaya", "tidak waras", "kurang waras",
    "obsesi", "posesifnya", "mengendalikan orang", "mempermainkan orang",
  ],
  guarded: [
    "tsundere", "gengsi", "jutek", "jaga jarak", "susah membuka diri",
    "sulit membuka diri", "tertutup", "defensif", "malu-malu",
    "pura-pura tidak peduli", "pura pura tidak peduli",
  ],
  warm: [
    "hangat", "ramah", "penyayang", "perhatian", "lembut", "baik hati",
    "mudah akrab", "terbuka", "supel", "keibuan", "penuh kasih",
  ],
  cold: [
    "dingin", "cuek", "datar", "tanpa ekspresi", "apatis", "acuh",
    "tidak peduli", "stoik", "pendiam", "irit bicara", "kaku",
  ],
  anxious: [
    "cemas", "gelisah", "overthinking", "panik", "takut ditinggal",
    "insecure", "tidak percaya diri", "ragu-ragu", "khawatir terus",
    "trauma", "ptsd",
  ],
  melancholic: [
    "melankolis", "muram", "sedih", "depresi", "hampa", "kesepian",
    "menyendiri", "penyendiri", "suka hujan", "nostalgia",
  ],
  cheerful: [
    "ceria", "periang", "enerjik", "semangat", "berisik", "heboh",
    "optimis", "selalu tertawa", "gampang tertawa", "hiperaktif",
  ],
  stable: [
    "stabil", "tenang", "dewasa", "bijak", "sabar", "terkendali",
    "konsisten", "seimbang", "rasional",
  ],
};

function scoreSignals(text: string, signals: string[]): number {
  let score = 0;
  for (const signal of signals) {
    if (text.includes(signal)) score += signal.includes(" ") ? 2 : 1;
  }
  return score;
}

export interface PersonaProfileInput {
  personality?: string;
  mentalState?: string;
  otherDescription?: string;
  relationship?: string;
  chronotype?: Chronotype;
}

/**
 * Turunkan profil mood dari isi profil karakter. Mental state diberi
 * bobot ekstra karena di situlah kasus khusus seperti Lily ditulis.
 * Karakter aktif malam dengan mental yang gelisah atau aneh masuk
 * arketipe volatile, bukan sekadar bergeser jam online.
 */
export function deriveMoodProfile(input: PersonaProfileInput): MoodProfile {
  const text = [
    input.personality,
    input.mentalState,
    input.otherDescription,
    input.relationship,
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
  const mental = (input.mentalState ?? "").toLowerCase();

  const scores = (Object.keys(ARCHETYPE_SIGNALS) as MoodArchetype[]).map(
    (type) => ({
      type,
      score:
        scoreSignals(text, ARCHETYPE_SIGNALS[type]) +
        scoreSignals(mental, ARCHETYPE_SIGNALS[type]),
    })
  );

  // Aktif malam karena mentalnya adalah sinyal kuat mood yang tidak
  // biasa: malam hidup, siang lesu, ayunan lebih liar.
  const nightMental =
    input.chronotype === "night-owl" &&
    (mental.includes("malam") ||
      mental.includes("insomnia") ||
      mental.includes("susah tidur") ||
      mental.includes("sulit tidur") ||
      mental.includes("tidak bisa tidur") ||
      mental.includes("gelisah") ||
      mental.includes("cemas") ||
      mental.includes("aneh"));
  if (nightMental) {
    const volatile = scores.find((s) => s.type === "volatile");
    if (volatile) volatile.score += 4;
    const anxious = scores.find((s) => s.type === "anxious");
    if (anxious) anxious.score += 1;
  }

  // Kombinasi sifat gelap adalah kasus khusus, bukan sekadar dingin.
  // Dua atau lebih dari obsesif, posesif, manipulatif, licik, dan
  // sejenisnya mengalahkan sinyal dingin atau datar, supaya karakter
  // seperti Lily tampil relationship ???, bukan Asing seperlunya.
  const darkTraits = [
    "obsesif", "posesif", "manipulatif", "licik", "yandere",
    "psikopat", "sosiopat", "menguntit", "stalker", "sadis",
  ].filter((trait) => text.includes(trait)).length;
  if (darkTraits >= 2) {
    const volatile = scores.find((s) => s.type === "volatile");
    if (volatile) volatile.score += darkTraits * 3;
  }

  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];
  const archetype: MoodArchetype =
    best && best.score > 0 ? best.type : "stable";
  const spec = ARCHETYPES[archetype];

  // Sinyal liar tambahan memperlebar rentang sedikit, sinyal stabil
  // mempersempitnya, tetap di dalam batas arketipe.
  const wildBonus = Math.min(
    8,
    scoreSignals(text, ARCHETYPE_SIGNALS.volatile) * 2
  );
  const calmBonus = Math.min(
    8,
    scoreSignals(text, ARCHETYPE_SIGNALS.stable) * 2
  );

  return {
    archetype,
    label:
      archetype === "volatile" && input.chronotype === "night-owl"
        ? "Mood liar, hidup di malam hari"
        : spec.label,
    baseline: spec.baseline,
    rangeMin: Math.max(-98, spec.rangeMin - wildBonus + calmBonus),
    rangeMax: Math.min(98, spec.rangeMax + wildBonus - calmBonus),
    volatility: spec.volatility,
    speed: spec.speed,
    returnRate: spec.returnRate,
    baselineEnergy: spec.baselineEnergy,
    labels: [...spec.labels],
  };
}

export function moodProfileForArchetype(
  archetype: MoodArchetype
): MoodProfile {
  const spec = ARCHETYPES[archetype];
  return { archetype, ...spec, labels: [...spec.labels] };
}

/** Label mood khas persona untuk nilai mood tertentu. */
export function moodLabelFor(profile: MoodProfile, value: number): string {
  const clamped = clamp(value, profile.rangeMin, profile.rangeMax);
  const ratio =
    (clamped - profile.rangeMin) /
    Math.max(1, profile.rangeMax - profile.rangeMin);
  const idx = Math.min(
    profile.labels.length - 1,
    Math.max(0, Math.floor(ratio * profile.labels.length))
  );
  return profile.labels[idx];
}

/**
 * Kasus khusus seperti Lily: mood dan kedekatannya terlalu kompleks
 * dan tidak teratur untuk dideskripsikan label umum. Nilai tetap
 * dihitung di balik layar untuk konteks prompt, tapi yang tampil ke
 * user hanya "???" untuk relationship. Mood tetap label normal,
 * hanya ayunannya jauh lebih liar dan kurang stabil.
 */
export function isUnknowable(profile: MoodProfile): boolean {
  return profile.archetype === "volatile" && profile.volatility >= 0.85;
}

export function displayMoodLabel(profile: MoodProfile, value: number): string {
  // Mood selalu label normal, termasuk kasus khusus. Yang tidak
  // terdeskripsikan hanya kedekatannya.
  return moodLabelFor(profile, value);
}

export function displayRelationshipLabel(
  profile: MoodProfile,
  closeness: number
): string {
  return isUnknowable(profile)
    ? "???"
    : relationshipLabel(closeness, profile.archetype);
}

export function moodKeyFor(profile: MoodProfile, value: number): string {
  const clamped = clamp(value, profile.rangeMin, profile.rangeMax);
  const ratio =
    (clamped - profile.rangeMin) /
    Math.max(1, profile.rangeMax - profile.rangeMin);
  const idx = Math.min(6, Math.max(0, Math.floor(ratio * 7)));
  return `${profile.archetype}_${idx}`;
}

/** Nilai awal mood dari label lama tersimpan, untuk migrasi data lama. */
export function legacyMoodValue(mood: string, profile: MoodProfile): number {
  const legacy: Record<string, number> = {
    tsundere_guarded: -8,
    tsundere_warming: 10,
    tsundere_attentive: 22,
    tsundere_fond: 42,
    tsundere_sulky: -26,
  };
  const base = legacy[mood] ?? profile.baseline;
  return clamp(base, profile.rangeMin, profile.rangeMax);
}

/**
 * Mood efektif sekarang: nilai tersimpan tertarik ke baseline
 * seiring waktu, lalu digeser ritme hidupnya. Lily malam hari lebih
 * hidup dan aneh, siang lesu. Laura dini hari mengantuk. Ini tidak
 * disimpan, dihitung saat dibaca.
 */
export function effectiveMood(params: {
  profile: MoodProfile;
  storedValue: number;
  storedEnergy: number;
  hoursSinceInteraction: number;
  hourWib: number;
  chronotype?: Chronotype;
}): { value: number; energy: number; label: string; note: string } {
  const { profile } = params;
  const decay = Math.exp(
    -profile.returnRate * Math.max(0, params.hoursSinceInteraction)
  );
  let value =
    profile.baseline + (params.storedValue - profile.baseline) * decay;
  let energy =
    profile.baselineEnergy +
    (params.storedEnergy - profile.baselineEnergy) * decay;
  let note = "";

  const hour = params.hourWib;
  if (params.chronotype === "night-owl") {
    if (hour >= 21 || hour < 4) {
      // Malam adalah jam hidupnya: energi naik, mood bergeser ke
      // sisi terang khasnya, untuk volatile terasa makin aneh.
      energy += 26;
      value += profile.archetype === "volatile" ? 14 : 8;
      note = "malam hari, jam hidupnya, moodnya lebih menyala dan aneh";
    } else if (hour >= 8 && hour < 16) {
      energy -= 28;
      value -= profile.archetype === "volatile" ? 12 : 6;
      note = "siang hari, jam tidurnya, dia lesu dan setengah sadar";
    }
  } else if (params.chronotype === "early-bird") {
    if (hour >= 5 && hour < 10) {
      energy += 18;
      value += 6;
      note = "pagi hari, jam terbaiknya";
    } else if (hour >= 22 || hour < 4) {
      energy -= 24;
      value -= 8;
      note = "sudah lewat jam tidurnya, dia mengantuk";
    }
  } else {
    if (hour >= 0 && hour < 5) {
      energy -= 22;
      value -= 6;
      note = "dini hari, dia mengantuk";
    } else if (hour >= 21) {
      energy -= 6;
      value += 4;
      note = "malam, suasana lebih rileks";
    }
  }

  if (params.hoursSinceInteraction >= 48) {
    value -= profile.archetype === "guarded" ? 10 : 6;
    note = note || "lama tidak ada kabar, ada rasa ditinggal tipis";
  }

  value = clamp(value, profile.rangeMin, profile.rangeMax);
  energy = clamp(energy, 0, 100);
  return { value, energy, label: moodLabelFor(profile, value), note };
}

// ------------------------------------------------------------------
// Relationship: satu sumbu kedekatan.
// ------------------------------------------------------------------

export interface RelationshipTier {
  min: number;
  label: string;
  /** Varian label khas arketipe, bila ada. */
  variants?: Partial<Record<MoodArchetype, string>>;
}

export const RELATIONSHIP_TIERS: RelationshipTier[] = [
  { min: 0, label: "Musuh" },
  { min: 8, label: "Tidak suka" },
  {
    min: 18,
    label: "Asing",
    variants: {
      volatile: "Asing, sedang diamati dari jauh",
      guarded: "Asing, masih jaga jarak",
      cold: "Asing, seperlunya saja",
    },
  },
  {
    min: 33,
    label: "Kenalan",
    variants: {
      volatile: "Kenalan yang menarik perhatiannya",
      guarded: "Kenalan, mulai cair sedikit",
    },
  },
  {
    min: 48,
    label: "Teman",
    variants: {
      volatile: "Teman yang dipilihnya sendiri",
      guarded: "Teman, gengsi menipis",
      cold: "Teman, untuk ukurannya itu besar",
    },
  },
  {
    min: 63,
    label: "Dekat",
    variants: {
      volatile: "Dekat, masuk lingkaran anehnya",
      guarded: "Dekat, diam-diam perhatian",
    },
  },
  {
    min: 80,
    label: "Sangat dekat",
    variants: {
      volatile: "Sangat dekat, dipercaya melihat sisi liarnya",
      guarded: "Sangat dekat, gengsi tinggal formalitas",
    },
  },
  { min: 93, label: "Ikatan istimewa" },
];

export function relationshipLabel(
  closeness: number,
  archetype?: MoodArchetype
): string {
  let tier = RELATIONSHIP_TIERS[0];
  for (const candidate of RELATIONSHIP_TIERS) {
    if (closeness >= candidate.min) tier = candidate;
  }
  return (archetype && tier.variants?.[archetype]) || tier.label;
}

/** Kedekatan awal dari teks hubungan di profil karakter. */
export function initialCloseness(input: {
  relationship?: string;
  isLaura?: boolean;
}): number {
  const text = (input.relationship ?? "").toLowerCase();
  if (/(musuh|bermusuhan|membenci)/.test(text)) return 5;
  if (/(tidak suka|nggak suka|gak suka|benci|jengkel)/.test(text)) return 13;
  if (/(pacar|kekasih|tunangan|suami|istri|pasangan)/.test(text)) return 78;
  if (/(sahabat|teman dekat|sangat dekat|keluarga|saudara|kakak|adik)/.test(text))
    return 68;
  if (/(teman lama|teman|kawan)/.test(text)) return 52;
  if (/(kenalan|rekan|teman sekelas|teman kerja)/.test(text)) return 38;
  if (/(orang asing|asing|baru kenal|belum kenal)/.test(text)) return 22;
  return input.isLaura ? 24 : 26;
}

// ------------------------------------------------------------------
// Sinyal dan perubahan per giliran, dengan penangkalan ekstrem.
// ------------------------------------------------------------------

export interface TurnSignals {
  sad: boolean;
  positive: number;
  strongPositive: boolean;
  rude: boolean;
  personal: boolean;
  apology: boolean;
  boundaryPush: boolean;
  betrayal: boolean;
  bigEvent: boolean;
  support: boolean;
}

const SAD_WORDS = [
  "capek", "sedih", "gagal", "nangis", "menangis", "sakit", "stres",
  "stress", "cemas", "takut", "kecewa", "patah hati", "sendirian",
  "kesepian", "nyerah", "menyerah", "burnout", "overthinking",
];
const POSITIVE_WORDS = [
  "makasih", "terima kasih", "senang", "seru", "lucu", "gemas",
  "kangen", "sayang", "cinta", "hebat", "keren", "bangga", "nyaman",
  "bahagia", "semangat", "wkwk", "haha", "hehe",
];
const STRONG_POSITIVE_WORDS = [
  "kangen", "sayang", "cinta", "terima kasih banyak", "makasih banyak",
];
const RUDE_WORDS = [
  "bodoh", "tolol", "diam", "berisik", "nyebelin", "benci kamu",
  "pergi sana", "goblok", "anjing", "bangsat",
];
const PERSONAL_WORDS = [
  "aku merasa", "aku takut", "aku pengen", "aku ingin", "mimpiku",
  "keluargaku", "ibuku", "ayahku", "dulu aku", "rahasia",
];
const APOLOGY_WORDS = ["maaf", "minta maaf", "aku salah", "salahku"];
const BOUNDARY_PUSH_WORDS = [
  "kamu milikku", "jangan pergi", "jangan tinggalin", "harus nurut",
  "pokoknya harus", "kalau kamu pergi", "aku bunuh diri",
  "jangan dekat-dekat orang lain", "jangan bicara dengan orang lain",
  "balas sekarang juga", "kenapa lama balas",
];
const BETRAYAL_WORDS = [
  "mengkhianati", "berkhianat", "menipu", "bohongi", "membohongi",
  "menyerang", "memukul", "mendorong", "mengancam", "mencuri",
  "meninggalkan dia", "kabur meninggalkannya",
];
const BIG_EVENT_WORDS = [
  "menyelamatkan", "menolong", "melindungi", "memeluk", "menggenggam",
  "berjanji", "janji", "rahasia terbesar", "mengaku", "pengakuan",
  "hampir mati", "kecelakaan", "bertarung", "melawan bersama",
  "mengorbankan", "menangis di pelukan",
];
const SUPPORT_WORDS = [
  "aku di sini", "aku disini", "tidak apa-apa", "nggak apa-apa",
  "gak apa-apa", "kamu kuat", "aku temani", "aku dengarkan",
  "cerita saja", "aku percaya kamu",
];

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}
function countAny(text: string, words: string[]): number {
  return words.reduce((n, w) => (text.includes(w) ? n + 1 : n), 0);
}

export function detectSignals(userText: string): TurnSignals {
  const text = userText.toLowerCase();
  return {
    sad: hasAny(text, SAD_WORDS),
    positive: countAny(text, POSITIVE_WORDS),
    strongPositive: hasAny(text, STRONG_POSITIVE_WORDS),
    rude: hasAny(text, RUDE_WORDS),
    personal: hasAny(text, PERSONAL_WORDS),
    apology: hasAny(text, APOLOGY_WORDS),
    boundaryPush: hasAny(text, BOUNDARY_PUSH_WORDS),
    betrayal: hasAny(text, BETRAYAL_WORDS),
    bigEvent: hasAny(text, BIG_EVENT_WORDS),
    support: hasAny(text, SUPPORT_WORDS),
  };
}

/** Batas gerak kedekatan per hari WIB, penangkalan farming label. */
export const DAILY_CLOSENESS_GAIN_CAP = 4;
export const DAILY_CLOSENESS_LOSS_CAP = 6;

export interface PersonaStateValues {
  closeness: number;
  moodValue: number;
  moodEnergy: number;
  dayKey: string;
  dayGain: number;
  dayLoss: number;
}

export function wibDayKey(now: Date): string {
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

/**
 * Hitung state berikutnya sesudah satu giliran chat atau story.
 * Semua perubahan dibatasi per giliran dan per hari. Mood karakter
 * volatile bergerak jauh lebih besar daripada karakter stabil, tapi
 * tetap tidak membalik total karena satu pesan, kecuali peristiwa
 * besar di story dan itu pun dibatasi rentang khasnya.
 */
export function nextPersonaState(params: {
  profile: MoodProfile;
  current: PersonaStateValues;
  userText: string;
  hasImage: boolean;
  mode: "chat" | "story";
  gapHours: number;
  hourWib: number;
  chronotype?: Chronotype;
  now?: Date;
  signals?: TurnSignals;
}): PersonaStateValues & { closenessDelta: number; moodDelta: number } {
  const now = params.now ?? new Date();
  const signals = params.signals ?? detectSignals(params.userText);
  const { profile } = params;
  const dayKey = wibDayKey(now);
  const sameDay = params.current.dayKey === dayKey;
  let dayGain = sameDay ? params.current.dayGain : 0;
  let dayLoss = sameDay ? params.current.dayLoss : 0;

  // Mood efektif saat giliran ini terjadi jadi titik berangkat,
  // supaya jam dan ritme ikut terasa, bukan cuma isi pesan.
  const effective = effectiveMood({
    profile,
    storedValue: params.current.moodValue,
    storedEnergy: params.current.moodEnergy,
    hoursSinceInteraction: params.gapHours,
    hourWib: params.hourWib,
    chronotype: params.chronotype,
  });

  // --- Mood ---
  let moodPush = 0;
  if (signals.positive > 0) moodPush += Math.min(3, signals.positive) * 4;
  if (signals.strongPositive) moodPush += 6;
  if (signals.support) moodPush += 5;
  if (signals.personal) moodPush += 3;
  if (signals.apology) moodPush += 4;
  if (signals.sad) moodPush -= 4; // ikut merasakan, bukan marah
  if (signals.rude) moodPush -= 16;
  if (signals.boundaryPush) moodPush -= 12;
  if (signals.betrayal) moodPush -= 26;
  if (signals.bigEvent && params.mode === "story") moodPush += 18;
  if (params.hasImage) moodPush += 2;

  const moodCap =
    (params.mode === "story" && signals.bigEvent ? 34 : 20) *
    (0.35 + profile.volatility * 0.85) *
    (0.5 + profile.speed * 0.7);
  const moodDelta = clamp(moodPush * profile.speed, -moodCap, moodCap);
  const moodValue = clamp(
    effective.value + moodDelta,
    profile.rangeMin,
    profile.rangeMax
  );
  const moodEnergy = clamp(
    effective.energy +
      (signals.bigEvent ? 10 : 0) +
      (signals.rude || signals.betrayal ? 8 : 0) -
      (signals.sad ? 6 : 0),
    0,
    100
  );

  // --- Kedekatan satu sumbu ---
  const len = params.userText.trim().length;
  let points = 0.14;
  if (len > 120) points += 0.14;
  else if (len > 50) points += 0.06;
  if (params.hasImage) points += 0.1;
  if (signals.personal) points += 0.16;
  if (signals.sad) points += 0.1;
  if (signals.support) points += 0.14;
  if (signals.strongPositive) points += 0.08;
  if (signals.apology) points += 0.1;
  if (params.mode === "story") points += 0.08;
  if (params.mode === "story" && signals.bigEvent) points += 0.9;

  // Makin dekat makin susah makin dekat, dan pengulangan dalam
  // sehari makin tidak berarti.
  const tier =
    params.current.closeness < 33
      ? 1
      : params.current.closeness < 48
        ? 0.75
        : params.current.closeness < 63
          ? 0.55
          : params.current.closeness < 80
            ? 0.35
            : params.current.closeness < 93
              ? 0.18
              : 0.08;
  const repetitionFactor = 1 / (1 + dayGain * 0.55);
  let gain = points * tier * repetitionFactor;

  let loss = 0;
  if (signals.rude) loss += 1.1;
  if (signals.boundaryPush) loss += 0.9;
  if (signals.betrayal) loss += params.mode === "story" ? 2.6 : 1.6;
  if (params.gapHours >= 24 * 14) loss += 1.5;
  else if (params.gapHours >= 24 * 7) loss += 0.8;
  else if (params.gapHours >= 72) loss += 0.3;
  // Minta maaf menahan sebagian kehilangan, tidak menghapusnya.
  if (signals.apology) loss *= 0.45;
  // Kasar atau melanggar batasan membatalkan kenaikan giliran ini.
  if (signals.rude || signals.boundaryPush || signals.betrayal) gain = 0;

  const perTurnGainCap = params.mode === "story" && signals.bigEvent ? 2.2 : 1.2;
  const perTurnLossCap = params.mode === "story" && signals.betrayal ? 3.2 : 2;
  gain = Math.min(gain, perTurnGainCap, Math.max(0, DAILY_CLOSENESS_GAIN_CAP - dayGain));
  loss = Math.min(loss, perTurnLossCap, Math.max(0, DAILY_CLOSENESS_LOSS_CAP - dayLoss));

  const closenessDelta = gain - loss;
  const closeness = clamp(params.current.closeness + closenessDelta, 0, 100);
  dayGain += gain;
  dayLoss += loss;

  return {
    closeness,
    moodValue,
    moodEnergy,
    dayKey,
    dayGain,
    dayLoss,
    closenessDelta,
    moodDelta,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

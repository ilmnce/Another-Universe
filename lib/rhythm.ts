/**
 * Ritme hidup per persona: kurva peluang online per jam WIB yang
 * diturunkan dari personalitas, keadaan mental, dan deskripsi lain
 * karakter, bukan satu peluang umum untuk semua.
 *
 * Contoh: Lily yang mentalnya membuatnya aktif malam hari mendapat
 * kurva night-owl, malam peluang online tinggi, siang rendah karena
 * tidur. Karakter pagi mendapat kurva early-bird, dan seterusnya.
 * Ritme ditentukan sekali saat karakter dibuat atau diedit, lalu
 * tersimpan. Blok 35 menit di presence tetap penentu stabilnya,
 * peluangnya saja yang berasal dari kurva karakter ini.
 */

export type Chronotype =
  | "night-owl"
  | "early-bird"
  | "day"
  | "evening"
  | "irregular";

export interface PersonaRhythm {
  chronotype: Chronotype;
  /** Label halus untuk profil, tanpa angka teknis. */
  label: string;
  /** Peluang online per jam WIB, indeks 0..23. */
  curve: number[];
  /** Jam tidur utama, untuk konteks dan label. */
  sleepStartHour: number;
  wakeHour: number;
  /** Kecenderungan membalas saat online, 0..1. */
  responsiveness: number;
  /** Geser kurva sekian jam di akhir pekan, tidur lebih larut. */
  weekendShiftHours: number;
}

const CURVES: Record<Chronotype, number[]> = {
  // Aktif malam sampai dini hari, tidur siang.
  "night-owl": [
    0.9, 0.88, 0.82, 0.7, 0.45, 0.25, 0.14, 0.09, 0.08, 0.09, 0.11, 0.14,
    0.18, 0.2, 0.22, 0.26, 0.32, 0.42, 0.55, 0.68, 0.78, 0.85, 0.9, 0.92,
  ],
  // Bangun subuh atau pagi, tidur awal malam.
  "early-bird": [
    0.03, 0.02, 0.02, 0.05, 0.35, 0.75, 0.88, 0.9, 0.88, 0.85, 0.82, 0.8,
    0.72, 0.68, 0.72, 0.75, 0.72, 0.65, 0.55, 0.42, 0.28, 0.15, 0.07, 0.04,
  ],
  // Ritme umum siang sampai malam, seperti Laura.
  day: [
    0.12, 0.1, 0.09, 0.09, 0.12, 0.35, 0.6, 0.68, 0.72, 0.8, 0.82, 0.8,
    0.68, 0.65, 0.78, 0.82, 0.82, 0.8, 0.86, 0.88, 0.88, 0.86, 0.8, 0.55,
  ],
  // Tenang pagi, hidup sore sampai malam.
  evening: [
    0.35, 0.25, 0.18, 0.12, 0.1, 0.14, 0.22, 0.3, 0.38, 0.45, 0.5, 0.52,
    0.55, 0.55, 0.58, 0.62, 0.7, 0.8, 0.88, 0.9, 0.9, 0.86, 0.78, 0.6,
  ],
  // Jadwal berantakan, peluang datar sepanjang hari.
  irregular: [
    0.55, 0.52, 0.5, 0.48, 0.45, 0.45, 0.48, 0.52, 0.55, 0.58, 0.6, 0.6,
    0.58, 0.56, 0.58, 0.6, 0.62, 0.64, 0.66, 0.68, 0.68, 0.66, 0.62, 0.58,
  ],
};

const META: Record<
  Chronotype,
  { label: string; sleepStartHour: number; wakeHour: number; weekendShiftHours: number }
> = {
  "night-owl": {
    label: "Aktif malam hari, tidur siang",
    sleepStartHour: 6,
    wakeHour: 15,
    weekendShiftHours: 1,
  },
  "early-bird": {
    label: "Aktif sejak pagi, tidur awal",
    sleepStartHour: 22,
    wakeHour: 5,
    weekendShiftHours: 1,
  },
  day: {
    label: "Aktif siang sampai malam",
    sleepStartHour: 0,
    wakeHour: 6,
    weekendShiftHours: 1,
  },
  evening: {
    label: "Hidup sore sampai malam",
    sleepStartHour: 2,
    wakeHour: 9,
    weekendShiftHours: 1,
  },
  irregular: {
    label: "Ritme tidurnya tidak teratur",
    sleepStartHour: 3,
    wakeHour: 10,
    weekendShiftHours: 0,
  },
};

export function rhythmForChronotype(
  chronotype: Chronotype,
  responsiveness = 0.7
): PersonaRhythm {
  const meta = META[chronotype];
  return {
    chronotype,
    label: meta.label,
    curve: [...CURVES[chronotype]],
    sleepStartHour: meta.sleepStartHour,
    wakeHour: meta.wakeHour,
    responsiveness: clamp01(responsiveness),
    weekendShiftHours: meta.weekendShiftHours,
  };
}

/** Ritme Laura: siang sampai malam, tidak selalu online atau offline. */
export const LAURA_RHYTHM: PersonaRhythm = rhythmForChronotype("day", 0.75);

function clamp01(value: number): number {
  return Math.min(0.97, Math.max(0.02, value));
}

const SIGNALS: Record<Chronotype, string[]> = {
  "night-owl": [
    "aktif malam", "hidup malam", "begadang", "nokturnal", "nocturnal",
    "night owl", "susah tidur", "sulit tidur", "insomnia", "tengah malam",
    "dini hari", "tidur siang", "tidur pagi", "bangun sore", "bangun malam",
    "bangun siang", "vampir", "kelelawar", "malam hari dia", "selalu malam",
    "lebih hidup di malam", "hidup di malam", "aktif di malam",
    "tidak bisa tidur", "nggak bisa tidur", "gak bisa tidur",
    "cemas di malam", "gelisah di malam", "pikiran ramai di malam",
    "overthinking malam", "kerja malam", "shift malam", "jaga malam",
  ],
  "early-bird": [
    "bangun pagi", "bangun subuh", "aktif pagi", "pagi hari dia",
    "early bird", "jogging pagi", "lari pagi", "sarapan pagi",
    "disiplin pagi", "tidur awal", "tidur cepat", "subuh", "fajar",
    "morning person", "rajin pagi",
  ],
  evening: [
    "aktif sore", "hidup sore", "sore hari dia", "senja", "petang",
    "aktif petang", "evening person",
  ],
  irregular: [
    "jadwal berantakan", "tidak teratur", "gak teratur", "nggak teratur",
    "ritme berantakan", "tidur kapan saja", "bangun kapan saja",
    "jadwal acak", "tidak punya jadwal", "semau sendiri soal tidur",
  ],
  day: [
    "sekolah", "kuliah", "kantor", "kerja kantoran", "kelas pagi",
    "jadwal normal", "tidur normal", "bangun normal",
  ],
};

const RESPONSIVE_SIGNALS = [
  "cepat membalas", "fast respon", "fast-respon", "selalu online",
  "nempel hp", "nempel ponsel", "pegang hp terus", "online terus",
  "responsif", "gercep",
];
const SLOW_SIGNALS = [
  "slow respon", "slow-respon", "jarang online", "jarang pegang hp",
  "sibuk banget", "sangat sibuk", "pendiam", "menyendiri", "introvert",
  "jarang membalas", "lama membalas",
];

function scoreSignals(text: string, signals: string[]): number {
  let score = 0;
  for (const signal of signals) {
    if (text.includes(signal)) score += signal.includes(" ") ? 2 : 1;
  }
  return score;
}

/**
 * Turunkan ritme dari isi profil karakter. Teks yang sama selalu
 * menghasilkan ritme yang sama, jadi stabil antar perangkat.
 */
export function deriveRhythm(input: {
  personality?: string;
  mentalState?: string;
  otherDescription?: string;
  physicalDescription?: string;
  relationship?: string;
}): PersonaRhythm {
  const text = [
    input.personality,
    input.mentalState,
    input.otherDescription,
    input.physicalDescription,
    input.relationship,
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();

  const scores = (Object.keys(SIGNALS) as Chronotype[]).map((type) => ({
    type,
    score: scoreSignals(text, SIGNALS[type]),
  }));
  // Mental state yang menyebut malam adalah sinyal kuat, beri bobot ekstra.
  const mental = (input.mentalState ?? "").toLowerCase();
  if (mental.includes("malam")) {
    const night = scores.find((s) => s.type === "night-owl");
    if (night) night.score += 2;
  }
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];
  const chronotype: Chronotype =
    best && best.score > 0 ? best.type : "day";

  let responsiveness = 0.7;
  responsiveness += scoreSignals(text, RESPONSIVE_SIGNALS) * 0.08;
  responsiveness -= scoreSignals(text, SLOW_SIGNALS) * 0.08;

  return rhythmForChronotype(chronotype, responsiveness);
}

/** Validasi ritme tersimpan dari database, jatuh ke ritme siang bila rusak. */
export function normalizeRhythm(raw: unknown): PersonaRhythm | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<PersonaRhythm>;
  const chronotype = value.chronotype;
  if (!chronotype || !(chronotype in CURVES)) return null;
  const base = rhythmForChronotype(
    chronotype,
    typeof value.responsiveness === "number" ? value.responsiveness : 0.7
  );
  if (
    Array.isArray(value.curve) &&
    value.curve.length === 24 &&
    value.curve.every((n) => typeof n === "number" && n >= 0 && n <= 1)
  ) {
    base.curve = value.curve.map(clamp01);
  }
  if (typeof value.label === "string" && value.label) base.label = value.label;
  return base;
}

/**
 * Peluang online pada jam WIB tertentu menurut kurva karakter.
 * Akhir pekan kurva bergeser lebih larut. Penyesuaian kecil dari
 * median personalitas dan pola jam balasan di log menggeser peluang
 * perlahan, tidak mengubah bentuk kurvanya.
 */
export function onlineProbability(
  rhythm: PersonaRhythm,
  hourWib: number,
  opts: { weekend?: boolean; adjust?: number } = {}
): number {
  const shift = opts.weekend ? rhythm.weekendShiftHours : 0;
  const hour = (((hourWib - shift) % 24) + 24) % 24;
  const base = rhythm.curve[hour] ?? 0.5;
  const responsivenessFactor = 0.85 + rhythm.responsiveness * 0.3;
  return clamp01(base * responsivenessFactor + (opts.adjust ?? 0));
}

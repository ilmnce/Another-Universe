/**
 * Sistem personalitas mengetik per persona Another Universe.
 *
 * Isi balasan tetap urusan persona/model. Modul ini mengatur cara
 * balasan itu dikirim seperti orang beneran: kadang beberapa bubble
 * pendek berurutan, kadang satu long text, kecepatan mengetik,
 * kerapian tanda baca, peluang typo, dan koreksi susulan.
 */

export interface TypingPersonality {
  id: string;
  label: string;
  /** Kecepatan mengetik efektif, karakter per detik. */
  charsPerSecond: number;
  /** Peluang balasan dipecah jadi beberapa bubble. */
  multiBubbleChance: number;
  /** Maksimal bubble dalam satu balasan. */
  maxBubbles: number;
  /** Peluang satu typo muncul dalam satu balasan. */
  typoChance: number;
  /** Peluang typo dikoreksi lewat bubble susulan. */
  correctionChance: number;
  /** 0 sampai 1, seberapa rapi tanda baca dipertahankan. */
  punctuationCare: number;
  /** 0 sampai 1, seberapa sering awal kalimat dikapitalkan. */
  capitalizationCare: number;
  /** Peluang emoji/slang ringan diselipkan model. */
  emojiChance: number;
  slangChance: number;
  /** Jeda berpikir sebelum bubble pertama, milidetik. */
  initialDelayMs: [number, number];
  /** Jeda antar bubble, milidetik. */
  betweenBubbleMs: [number, number];
  /** Di atas panjang ini balasan cenderung jadi long text. */
  longTextChars: number;
  styleNotes: string;
}

export const TYPING_PRESETS: Record<string, TypingPersonality> = {
  // Dingin: singkat, cepat, tanda baca seadanya, typo dibiarkan.
  cold: {
    id: "cold",
    label: "Dingin",
    charsPerSecond: 42,
    multiBubbleChance: 0.72,
    maxBubbles: 4,
    typoChance: 0.16,
    correctionChance: 0.15,
    punctuationCare: 0.25,
    capitalizationCare: 0.2,
    emojiChance: 0.01,
    slangChance: 0.25,
    initialDelayMs: [250, 800],
    betweenBubbleMs: [250, 650],
    longTextChars: 520,
    styleNotes:
      "Ketik singkat dan seperlunya. Sering tanpa tanda titik di akhir, kapitalisasi seadanya, tanda tanya kadang hilang. Jangan terdengar antusias berlebihan.",
  },
  // Perfeksionis: mengetik lama, rapi, hampir tidak pernah typo.
  perfectionist: {
    id: "perfectionist",
    label: "Perfeksionis",
    charsPerSecond: 17,
    multiBubbleChance: 0.35,
    maxBubbles: 3,
    typoChance: 0.015,
    correctionChance: 0.95,
    punctuationCare: 0.98,
    capitalizationCare: 0.98,
    emojiChance: 0.02,
    slangChance: 0.08,
    initialDelayMs: [1200, 2600],
    betweenBubbleMs: [800, 1500],
    longTextChars: 380,
    styleNotes:
      "Tulis rapi dengan kapitalisasi dan tanda baca yang benar. Lebih suka satu pesan utuh yang dipikirkan dulu daripada celetukan beruntun.",
  },
  // Laura: tsundere perfeksionis. Rapi dan gengsi, mengetik agak lama
  // karena mikir dulu, tapi kalau salting atau kesal balasannya pecah
  // jadi beberapa bubble pendek dan sesekali kepleset typo.
  laura: {
    id: "laura",
    label: "Laura",
    charsPerSecond: 24,
    multiBubbleChance: 0.62,
    maxBubbles: 4,
    typoChance: 0.07,
    correctionChance: 0.65,
    punctuationCare: 0.88,
    capitalizationCare: 0.85,
    emojiChance: 0.03,
    slangChance: 0.3,
    initialDelayMs: [700, 1800],
    betweenBubbleMs: [450, 1100],
    longTextChars: 460,
    styleNotes:
      "Kamu perfeksionis dan gengsi, jadi tulisanmu biasanya rapi. Tapi saat kesal, salting, atau menimpali celetukan, kamu mengirim beberapa pesan pendek berurutan seperti orang chat beneran. Saat topik serius atau menjelaskan sesuatu, satu pesan panjang yang utuh lebih cocok. Sesekali, sangat jarang, kamu bisa kepleset satu typo kecil saat buru-buru atau salah tingkah, lalu kadang mengoreksinya dengan pesan singkat. Jangan sengaja membuat typo di setiap balasan.",
  },
  // Lily Experimental: rapi dan terkendali, jeda berpikir seperti
  // sedang menilai, bubble pendek saat menguji atau menghukum diam.
  "lily-experimental": {
    id: "lily-experimental",
    label: "Lily",
    charsPerSecond: 26,
    multiBubbleChance: 0.55,
    maxBubbles: 3,
    typoChance: 0.02,
    correctionChance: 0.9,
    punctuationCare: 0.95,
    capitalizationCare: 0.95,
    emojiChance: 0.01,
    slangChance: 0.05,
    initialDelayMs: [900, 2200],
    betweenBubbleMs: [600, 1300],
    longTextChars: 520,
    styleNotes:
      "Tulis rapi dan elegan, tanda baca terjaga. Saat menguji atau menempel, kirim dua sampai tiga bubble pendek berurutan. Saat memikat atau menjelaskan, satu pesan panjang yang terkendali. Hampir tidak pernah typo.",
  },
};

export function getTypingPersonality(personaId = "laura"): TypingPersonality {
  return TYPING_PRESETS[personaId] ?? TYPING_PRESETS.laura;
}

export const BUBBLE_MARKER = "[[bubble]]";

/** Instruksi format yang ditempel ke system prompt persona. */
export function buildTypingInstruction(profile: TypingPersonality): string {
  return [
    "",
    "[CARA MENGIRIM CHAT]",
    profile.styleNotes,
    `Kamu bebas memilih format tiap balasan: satu pesan utuh, atau beberapa bubble chat terpisah. Kalau memilih beberapa bubble, pisahkan tiap bubble dengan baris yang isinya persis ${BUBBLE_MARKER}. Jangan memakai penanda itu di dalam kalimat, dan jangan menjelaskan format ini ke user.`,
    "Jumlah bubble tergantung konteks, bukan pola tetap. Default-nya satu bubble. Jawaban singkat, sapaan, dan konfirmasi cukup satu bubble pendek. Reaksi kaget, kesal, salting, atau celetukan beruntun boleh dua sampai tiga bubble pendek. Penjelasan, cerita, atau topik serius satu long text utuh. Empat bubble hanya sesekali kalau obrolannya memang ramai dan tiap bubble punya isi sendiri, jangan jadikan empat sebagai kebiasaan dan jangan memecah kalimat hanya demi jumlah.",
  ].join("\n");
}

export interface PlannedBubble {
  content: string;
  /** Lama indikator mengetik sebelum bubble ini muncul. */
  typingMs: number;
  /** Jeda diam sebelum mulai mengetik bubble ini. */
  pauseMs: number;
  isCorrection?: boolean;
}

type Rng = () => number;

function between(range: [number, number], rng: Rng): number {
  return Math.round(range[0] + rng() * (range[1] - range[0]));
}

function typingMsFor(text: string, profile: TypingPersonality, rng: Rng): number {
  const base = (text.length / profile.charsPerSecond) * 1000;
  const jitter = 0.85 + rng() * 0.35;
  // Dibatasi supaya user tidak menunggu terlalu lama.
  return Math.round(Math.min(4200, Math.max(650, base * jitter)));
}

function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g);
  return (parts ?? [text]).map((p) => p.trim()).filter(Boolean);
}

function chunkBubbles(parts: string[], maxBubbles: number): string[] {
  const clean = parts.map((p) => p.trim()).filter(Boolean);
  if (clean.length <= maxBubbles) return clean;
  const head = clean.slice(0, maxBubbles - 1);
  const tail = clean.slice(maxBubbles - 1).join(" ");
  return [...head, tail];
}

function applyPunctuationStyle(
  text: string,
  profile: TypingPersonality,
  rng: Rng
): string {
  let out = text.trim();
  if (rng() > profile.capitalizationCare && out.length > 1) {
    out = out.charAt(0).toLowerCase() + out.slice(1);
  }
  if (rng() > profile.punctuationCare) {
    out = out.replace(/[.!]+$/u, "");
    if (rng() > profile.punctuationCare) out = out.replace(/,+$/u, "");
  }
  return out;
}

const TYPO_SAFE = /^[A-Za-zÀ-ÿ]{5,}$/u;

function makeTypo(word: string, rng: Rng): string | null {
  const letters = [...word];
  if (letters.length < 5) return null;
  const mode = rng();
  if (mode < 0.55) {
    // Tukar dua huruf bersebelahan di tengah kata.
    const i = 1 + Math.floor(rng() * (letters.length - 3));
    [letters[i], letters[i + 1]] = [letters[i + 1], letters[i]];
  } else if (mode < 0.85) {
    // Hilangkan satu vokal di tengah.
    const vowelIdx = letters
      .map((c, i) => (/[aiueo]/i.test(c) && i > 0 && i < letters.length - 1 ? i : -1))
      .filter((i) => i >= 0);
    if (!vowelIdx.length) return null;
    letters.splice(vowelIdx[Math.floor(rng() * vowelIdx.length)], 1);
  } else {
    // Huruf dobel kepleset.
    const i = 1 + Math.floor(rng() * (letters.length - 2));
    letters.splice(i, 0, letters[i]);
  }
  const typo = letters.join("");
  return typo.toLowerCase() === word.toLowerCase() ? null : typo;
}

function injectTypo(
  bubbles: string[],
  profile: TypingPersonality,
  rng: Rng
): { bubbles: string[]; correction: string | null } {
  if (rng() >= profile.typoChance) return { bubbles, correction: null };

  const candidates: { bubble: number; word: string }[] = [];
  bubbles.forEach((bubble, bubbleIdx) => {
    for (const raw of bubble.split(/\s+/)) {
      const word = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      if (TYPO_SAFE.test(word)) candidates.push({ bubble: bubbleIdx, word });
    }
  });
  if (!candidates.length) return { bubbles, correction: null };

  const pick = candidates[Math.floor(rng() * candidates.length)];
  const typo = makeTypo(pick.word, rng);
  if (!typo) return { bubbles, correction: null };

  const next = [...bubbles];
  next[pick.bubble] = next[pick.bubble].replace(pick.word, typo);

  let correction: string | null = null;
  if (rng() < profile.correctionChance) {
    const forms = [`*${pick.word.toLowerCase()}`, `maksudku ${pick.word.toLowerCase()}`, `${pick.word.toLowerCase()} maksudnya`];
    correction = forms[Math.floor(rng() * forms.length)];
  }
  return { bubbles: next, correction };
}

export interface BubbleContext {
  /** Pesan user terakhir, untuk membaca konteks balasan. */
  userText?: string;
}

const SERIOUS_HINT =
  /\b(jelaskan|penjelasan|kenapa|bagaimana|gimana caranya|analisis|serius|detail|langkah|tutorial|perbedaan|menurutmu soal|ceritakan)\b/i;
const EMOTIONAL_HINT =
  /(hah+|eh+|loh+|astaga|serius\?|masa|kaget|kesal|marah|salting|malu|bercanda|iseng|wkwk|haha|!{1,}|\?{2,})/i;

/**
 * Target jumlah bubble dari konteks, bukan pola tetap.
 * Singkat dan serius satu bubble, emosional dua sampai tiga,
 * empat hanya sesekali saat obrolan memang ramai.
 */
export function targetBubbleCount(
  reply: string,
  profile: TypingPersonality,
  rng: Rng,
  context: BubbleContext = {}
): number {
  const userText = context.userText ?? "";
  const plainLength = reply.replaceAll(BUBBLE_MARKER, "").length;
  const sentences = splitSentences(reply.replaceAll(BUBBLE_MARKER, " "));
  const serious =
    plainLength > profile.longTextChars ||
    SERIOUS_HINT.test(userText) ||
    userText.length > 280;
  if (serious) return 1;
  const emotional = EMOTIONAL_HINT.test(reply) || EMOTIONAL_HINT.test(userText);
  // Celetukan emosional pendek tetap boleh pecah, jawaban singkat
  // biasa cukup satu bubble.
  if (sentences.length <= 1) return 1;
  if (plainLength <= 60 && !(emotional && sentences.length >= 3)) return 1;
  const lively = sentences.length >= 5 && plainLength >= 240;
  if (emotional) {
    if (lively && rng() < 0.22) return Math.min(4, profile.maxBubbles);
    return rng() < 0.55 ? 2 : 3;
  }
  // Obrolan biasa: kebanyakan satu atau dua, tiga sesekali,
  // empat langka. Personalitas yang suka multi-bubble menggeser
  // peluangnya, tapi tidak pernah mengunci jumlah.
  const multi = profile.multiBubbleChance;
  const roll = rng();
  if (roll > multi) return 1;
  if (lively && roll < 0.06) return Math.min(4, profile.maxBubbles);
  if (roll < multi * 0.3) return 3;
  return 2;
}

/** Gabungkan bagian berurutan sampai jumlahnya pas target. */
function mergeToCount(parts: string[], target: number): string[] {
  const clean = parts.map((p) => p.trim()).filter(Boolean);
  if (clean.length <= target) return clean;
  const out: string[] = [];
  for (let i = 0; i < target; i++) {
    const start = Math.floor((i * clean.length) / target);
    const end = Math.floor(((i + 1) * clean.length) / target);
    out.push(clean.slice(start, end).join(" "));
  }
  return out.filter(Boolean);
}

/**
 * Ubah teks balasan model jadi rencana pengiriman bubble.
 * Penanda [[bubble]] dari model dihormati. Tanpa penanda, keputusan
 * pecah atau long text diambil dari panjang, jumlah kalimat, dan
 * peluang multi-bubble personalitas.
 */
export function planReplyBubbles(
  raw: string,
  profile: TypingPersonality,
  rng: Rng = Math.random,
  context: BubbleContext = {}
): PlannedBubble[] {
  const text = raw.trim();
  if (!text) return [];

  const target = Math.min(
    profile.maxBubbles,
    targetBubbleCount(text, profile, rng, context)
  );
  let parts: string[];
  if (text.includes(BUBBLE_MARKER)) {
    // Penanda model dihormati sebagai bahan, tapi jumlah akhirnya
    // mengikuti konteks: empat bubble dari model untuk jawaban
    // singkat tetap digabung jadi satu.
    parts = mergeToCount(text.split(BUBBLE_MARKER), target);
    if (target === 1 && text.length > profile.longTextChars) {
      parts = [parts.join("\n\n")];
    }
  } else {
    const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const sentences = splitSentences(text.replace(/\n+/g, " "));
    if (target > 1) {
      // Gabungkan kalimat pendek bertetangga supaya bubble tidak
      // jadi serpihan satu dua kata semua.
      const grouped: string[] = [];
      for (const sentence of sentences) {
        const last = grouped[grouped.length - 1];
        if (last && last.length < 28 && rng() < 0.6) {
          grouped[grouped.length - 1] = `${last} ${sentence}`;
        } else {
          grouped.push(sentence);
        }
      }
      parts = mergeToCount(grouped, target);
    } else if (paragraphs.length > 1 && text.length > profile.longTextChars) {
      // Long text tetap satu bubble, paragraf dipertahankan.
      parts = [paragraphs.join("\n\n")];
    } else {
      parts = [text];
    }
  }

  parts = parts.map((p) => applyPunctuationStyle(p, profile, rng));
  const { bubbles, correction } = injectTypo(parts, profile, rng);
  if (correction) bubbles.push(correction);

  return bubbles.map((content, idx) => ({
    content,
    pauseMs: idx === 0 ? between(profile.initialDelayMs, rng) : between(profile.betweenBubbleMs, rng),
    typingMs: typingMsFor(content, profile, rng),
    isCorrection: correction !== null && idx === bubbles.length - 1,
  }));
}

/** Total perkiraan waktu pengiriman, untuk dibatasi pemanggil. */
export function totalPlanMs(plan: PlannedBubble[]): number {
  return plan.reduce((sum, b) => sum + b.pauseMs + b.typingMs, 0);
}

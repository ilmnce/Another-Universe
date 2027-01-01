import { pool } from "@/lib/db";
import { buildMoodContext, computeAutoMood } from "@/lib/mood";
import { getWibHour, hoursBetween } from "@/lib/time";
import { getCharacter, type AiCharacter } from "@/lib/characters";
import {
  deriveMoodProfile,
  displayMoodLabel,
  displayRelationshipLabel,
  effectiveMood,
  initialCloseness,
  isUnknowable,
  legacyMoodValue,
  moodKeyFor,
  moodLabelFor,
  nextPersonaState,
  relationshipLabel,
  wibDayKey,
  type MoodProfile,
  type PersonaStateValues,
} from "@/lib/persona-state";

// Tetap di-re-export supaya import lama tidak pecah.
export { buildMoodContext, computeAutoMood };

/**
 * State mood dan relationship per user dan per karakter.
 *
 * Relationship satu sumbu kedekatan, labelnya Musuh sampai Sangat
 * dekat. Mood per persona dengan rentang dan label khasnya, lihat
 * lib/persona-state.ts. Kasus khusus seperti Lily tampil "???" ke
 * user, nilai di balik layar tetap dihitung untuk prompt.
 *
 * Data lama hanya punya closeness dan label mood tsundere. Nilai
 * itu dimigrasikan wajar: closeness lama jadi kedekatan awal, label
 * mood lama jadi nilai mood awal di rentang persona ini.
 */
export type RelationshipState = {
  /** Kedekatan 0..100, satu sumbu relationship. */
  closeness: number;
  /** Kunci mood tersimpan, kompatibilitas tampilan lama. */
  mood: string;
  /** Label mood yang tampil ke user, "???" untuk kasus khusus. */
  moodLabel: string;
  /** Label kedekatan yang tampil, "???" untuk kasus khusus. */
  relationshipLabel: string;
  /** Label profil mood persona, "???" untuk kasus khusus. */
  moodProfileLabel: string;
  unknowable: boolean;
  lastInteractionAt: string;
  // Internal untuk prompt dan perhitungan berikutnya, tidak perlu
  // ditampilkan mentah ke user.
  profile: MoodProfile;
  values: PersonaStateValues;
  effectiveMoodValue: number;
  effectiveMoodEnergy: number;
  internalMoodLabel: string;
  internalRelationshipLabel: string;
  moodNote: string;
  personaName: string;
  chronotype: AiCharacter["rhythm"]["chronotype"];
};

let ensured: Promise<void> | null = null;
function ensureStateColumns(): Promise<void> {
  if (!ensured) {
    ensured = pool
      .query(
        `alter table relationship_state
           add column if not exists persona_state jsonb`
      )
      .then(() => undefined)
      .catch((err) => {
        ensured = null;
        throw err;
      });
  }
  return ensured;
}

function parseValues(
  raw: unknown,
  fallback: PersonaStateValues
): PersonaStateValues {
  if (!raw || typeof raw !== "object") return fallback;
  const v = raw as Partial<PersonaStateValues>;
  const num = (x: unknown, d: number) =>
    typeof x === "number" && Number.isFinite(x) ? x : d;
  return {
    closeness: num(v.closeness, fallback.closeness),
    moodValue: num(v.moodValue, fallback.moodValue),
    moodEnergy: num(v.moodEnergy, fallback.moodEnergy),
    dayKey: typeof v.dayKey === "string" ? v.dayKey : fallback.dayKey,
    dayGain: num(v.dayGain, 0),
    dayLoss: num(v.dayLoss, 0),
  };
}

async function resolveCharacter(
  userId: string,
  personaId: string,
  provided?: AiCharacter | null
): Promise<AiCharacter | null> {
  if (provided) return provided;
  return getCharacter(userId, personaId).catch(() => null);
}

function buildState(params: {
  character: AiCharacter | null;
  personaId: string;
  values: PersonaStateValues;
  lastInteractionAt: string;
  now: Date;
}): RelationshipState {
  const character = params.character;
  const profile = deriveMoodProfile({
    personality: character?.personality,
    mentalState: character?.mentalState,
    otherDescription: character?.otherDescription,
    relationship: character?.relationship,
    chronotype: character?.rhythm.chronotype,
  });
  const effective = effectiveMood({
    profile,
    storedValue: params.values.moodValue,
    storedEnergy: params.values.moodEnergy,
    hoursSinceInteraction: hoursBetween(params.lastInteractionAt, params.now),
    hourWib: getWibHour(params.now),
    chronotype: character?.rhythm.chronotype,
  });
  const unknowable = isUnknowable(profile);
  return {
    closeness: Math.round(params.values.closeness),
    mood: moodKeyFor(profile, effective.value),
    moodLabel: displayMoodLabel(profile, effective.value),
    relationshipLabel: displayRelationshipLabel(
      profile,
      params.values.closeness
    ),
    moodProfileLabel: profile.label,
    unknowable,
    lastInteractionAt: params.lastInteractionAt,
    profile,
    values: params.values,
    effectiveMoodValue: effective.value,
    effectiveMoodEnergy: effective.energy,
    internalMoodLabel: moodLabelFor(profile, effective.value),
    internalRelationshipLabel: relationshipLabel(
      params.values.closeness,
      profile.archetype
    ),
    moodNote: effective.note,
    personaName: character?.fullName.split(" ")[0] ?? params.personaId,
    chronotype: character?.rhythm.chronotype ?? "day",
  };
}

export async function getRelationshipState(
  userId: string,
  personaId = "laura",
  providedCharacter?: AiCharacter | null,
  now: Date = new Date()
): Promise<RelationshipState> {
  const character = await resolveCharacter(userId, personaId, providedCharacter);
  const profile = deriveMoodProfile({
    personality: character?.personality,
    mentalState: character?.mentalState,
    otherDescription: character?.otherDescription,
    relationship: character?.relationship,
    chronotype: character?.rhythm.chronotype,
  });
  const fallbackValues: PersonaStateValues = {
    closeness: initialCloseness({
      relationship: character?.relationship,
      isLaura: personaId === "laura",
    }),
    moodValue: profile.baseline,
    moodEnergy: profile.baselineEnergy,
    dayKey: wibDayKey(now),
    dayGain: 0,
    dayLoss: 0,
  };
  try {
    await ensureStateColumns();
    const res = await pool.query(
      `select closeness, mood, persona_state, last_interaction_at
       from relationship_state
       where user_id = $1 and persona_id = $2
       limit 1`,
      [userId, personaId]
    );
    const row = res.rows[0];
    if (!row) {
      return buildState({
        character,
        personaId,
        values: fallbackValues,
        lastInteractionAt: now.toISOString(),
        now,
      });
    }
    // Migrasi data lama: belum ada persona_state, pakai closeness
    // dan label mood lama sebagai titik berangkat.
    const legacyValues: PersonaStateValues = {
      ...fallbackValues,
      closeness:
        typeof row.closeness === "number" || row.closeness != null
          ? Number(row.closeness)
          : fallbackValues.closeness,
      moodValue: legacyMoodValue(String(row.mood ?? ""), profile),
    };
    const values = parseValues(row.persona_state, legacyValues);
    return buildState({
      character,
      personaId,
      values,
      lastInteractionAt: new Date(row.last_interaction_at).toISOString(),
      now,
    });
  } catch (err) {
    console.error("Failed to load relationship_state:", err);
    return buildState({
      character,
      personaId,
      values: fallbackValues,
      lastInteractionAt: now.toISOString(),
      now,
    });
  }
}

/**
 * Konteks mood dan relationship untuk prompt chat dan story.
 * Halus, tidak menyebut angka mentah sebagai perintah, dan menjaga
 * batasan persona supaya tidak berubah menempel atau membenci
 * total hanya karena beberapa pesan.
 */
export function buildRelationshipContext(
  state: RelationshipState,
  now: Date = new Date()
): string {
  void now;
  const closeness = state.values.closeness;
  const stage =
    closeness >= 93
      ? "Ikatan istimewa yang dibangun lama. Kedekatan ini dalam, tapi kamu tetap orang dengan hidup dan batasan sendiri."
      : closeness >= 80
        ? "Sangat dekat. Kamu percaya dan nyaman, kepedulian gampang bocor, tapi kamu tidak menempel dan tidak kehilangan dirimu."
        : closeness >= 63
          ? "Dekat. Kamu luwes dan berani membuka diri, sesuai personalitasmu."
          : closeness >= 48
            ? "Teman. Sudah akrab dan nyaman, kepercayaan masih dibangun pelan pelan."
            : closeness >= 33
              ? "Kenalan. Mulai akrab, tapi masih wajar menjaga sebagian dirimu."
              : closeness >= 18
                ? "Masih asing. Sopan dan wajar menjaga jarak, kedekatan dibangun dari kejadian, bukan kata manis sesaat."
                : closeness >= 8
                  ? "Kamu sedang tidak suka atau terluka. Dingin itu wajar, tapi jangan berubah jadi membenci total tanpa sebab besar."
                  : "Hubungan sedang bermusuhan. Kamu menjaga jarak dan batasan dengan tegas, tanpa jadi karikatur penjahat.";

  return `
[Mood dan Relationship]
- Mood ${state.personaName} sekarang: ${state.internalMoodLabel}${state.moodNote ? `, ${state.moodNote}` : ""}. Profil moodnya: ${state.profile.label}. Biarkan ini memengaruhi nada secara tipis, jangan disebutkan eksplisit, jangan diumumkan sebagai label.
- Kedekatan dengan user: ${state.internalRelationshipLabel}. ${stage}
- Perubahan perasaan itu bertahap. Beberapa pesan manis tidak membuatmu tiba tiba sangat dekat atau menempel, beberapa pesan kasar tidak membuatmu tiba tiba membenci total. Kamu tetap punya batasan, hidup, dan ritmemu sendiri sesuai personalitasmu.
`.trim();
}

export async function updateRelationshipAfterTurn(
  userId: string,
  personaId: string,
  params: {
    userText: string;
    hasImage: boolean;
    lastInteractionAt: string;
    closeness: number;
    mood: string;
    character?: AiCharacter | null;
    mode?: "chat" | "story";
    state?: RelationshipState;
  }
): Promise<void> {
  try {
    const now = new Date();
    const state =
      params.state ??
      (await getRelationshipState(userId, personaId, params.character, now));
    const next = nextPersonaState({
      profile: state.profile,
      current: state.values,
      userText: params.userText,
      hasImage: params.hasImage,
      mode: params.mode ?? "chat",
      gapHours: hoursBetween(params.lastInteractionAt, now),
      hourWib: getWibHour(now),
      chronotype: state.chronotype,
      now,
    });
    const values: PersonaStateValues = {
      closeness: next.closeness,
      moodValue: next.moodValue,
      moodEnergy: next.moodEnergy,
      dayKey: next.dayKey,
      dayGain: next.dayGain,
      dayLoss: next.dayLoss,
    };
    await ensureStateColumns();
    await pool.query(
      `insert into relationship_state
         (id, user_id, persona_id, closeness, mood, persona_state, last_interaction_at, updated_at)
       values ($1 || ':' || $2, $1::uuid, $2, $3, $4, $5::jsonb, now(), now())
       on conflict (user_id, persona_id) do update set
           closeness = $3,
           mood = $4,
           persona_state = $5::jsonb,
           last_interaction_at = now(),
           updated_at = now()`,
      [
        userId,
        personaId,
        Math.round(values.closeness),
        moodKeyFor(state.profile, values.moodValue),
        JSON.stringify(values),
      ]
    );
  } catch (err) {
    console.error("Failed to update relationship_state:", err);
  }
}

/** Bentuk aman untuk API dan UI, tanpa nilai internal mentah. */
export function publicRelationshipState(state: RelationshipState) {
  return {
    closeness: state.unknowable ? null : state.closeness,
    mood: state.mood,
    moodLabel: state.moodLabel,
    relationshipLabel: state.relationshipLabel,
    moodProfileLabel: state.moodProfileLabel,
    unknowable: state.unknowable,
    lastInteractionAt: state.lastInteractionAt,
  };
}

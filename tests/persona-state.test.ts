import { describe, expect, test } from "bun:test";
import {
  deriveMoodProfile,
  displayMoodLabel,
  displayRelationshipLabel,
  effectiveMood,
  initialCloseness,
  isUnknowable,
  moodLabelFor,
  nextPersonaState,
  relationshipLabel,
  type PersonaStateValues,
} from "../lib/persona-state";

const lily = deriveMoodProfile({
  personality: "Aneh, sulit ditebak, impulsif, mood swing",
  mentalState:
    "Mentalnya tidak stabil, selalu aktif malam hari, susah tidur, pikiran ramai di malam hari, moodnya aneh dan di luar nalar",
  chronotype: "night-owl",
});
const laura = deriveMoodProfile({
  personality: "Tsundere, perhatian, ingat obrolan lama.",
  chronotype: "day",
});
const stable = deriveMoodProfile({
  personality: "Tenang, dewasa, sabar, stabil dan konsisten",
  chronotype: "day",
});

function values(closeness: number): PersonaStateValues {
  return {
    closeness,
    moodValue: 0,
    moodEnergy: 50,
    dayKey: "2026-12-31",
    dayGain: 0,
    dayLoss: 0,
  };
}
const NOW = new Date("2026-12-31T10:00:00+07:00");

describe("mood per persona", () => {
  test("Lily volatile rentang lebar, Laura guarded sempit, stabil paling sempit", () => {
    expect(lily.archetype).toBe("volatile");
    expect(laura.archetype).toBe("guarded");
    expect(stable.archetype).toBe("stable");
    const width = (p: typeof lily) => p.rangeMax - p.rangeMin;
    expect(width(lily)).toBeGreaterThan(width(laura) + 60);
    expect(width(laura)).toBeGreaterThan(width(stable));
    expect(lily.volatility).toBeGreaterThan(stable.volatility * 3);
  });

  test("label mood khas persona berbeda", () => {
    expect(moodLabelFor(lily, 80)).toContain("Eforia");
    expect(moodLabelFor(laura, 50)).toContain("Lembut");
    expect(moodLabelFor(stable, 45)).toContain("Bahagia");
    expect(moodLabelFor(lily, -80)).toContain("Gelap");
  });

  test("kasus khusus relationship ???, mood tetap label normal", () => {
    expect(isUnknowable(lily)).toBe(true);
    expect(displayMoodLabel(lily, 80)).toContain("Eforia");
    expect(displayRelationshipLabel(lily, 70)).toBe("???");
    expect(isUnknowable(laura)).toBe(false);
    expect(displayMoodLabel(laura, 10) === "???").toBe(false);
    expect(displayRelationshipLabel(laura, 19)).toContain("Asing");
  });

  test("Lily asli licik obsesif posesif manipulatif tampil ???, bukan dingin", () => {
    const realLily = deriveMoodProfile({
      personality:
        "Sangat licik, pintar, obsesif, posesif, manipulatif, dingin dan datar ke orang lain",
      mentalState: "Selalu aktif malam hari karena mentalnya",
      chronotype: "night-owl",
    });
    expect(realLily.archetype).toBe("volatile");
    expect(isUnknowable(realLily)).toBe(true);
    expect(displayRelationshipLabel(realLily, 19)).toBe("???");
    expect(displayMoodLabel(realLily, 0) === "???").toBe(false);
  });

  test("Lily malam hidup, siang lesu", () => {
    const night = effectiveMood({
      profile: lily,
      storedValue: 0,
      storedEnergy: 50,
      hoursSinceInteraction: 1,
      hourWib: 23,
      chronotype: "night-owl",
    });
    const noon = effectiveMood({
      profile: lily,
      storedValue: 0,
      storedEnergy: 50,
      hoursSinceInteraction: 1,
      hourWib: 11,
      chronotype: "night-owl",
    });
    expect(night.energy).toBeGreaterThan(noon.energy + 40);
    expect(night.value).toBeGreaterThan(noon.value + 20);
  });

  test("satu pesan kasar menggerakkan Lily jauh lebih besar dari karakter stabil, tapi tidak membalik total", () => {
    const text = "bodoh, diam, pergi sana";
    const lilyNext = nextPersonaState({
      profile: lily,
      current: values(26),
      userText: text,
      hasImage: false,
      mode: "chat",
      gapHours: 0.1,
      hourWib: 23,
      chronotype: "night-owl",
      now: NOW,
    });
    const stableNext = nextPersonaState({
      profile: stable,
      current: values(26),
      userText: text,
      hasImage: false,
      mode: "chat",
      gapHours: 0.1,
      hourWib: 14,
      chronotype: "day",
      now: NOW,
    });
    expect(Math.abs(lilyNext.moodDelta)).toBeGreaterThan(
      Math.abs(stableNext.moodDelta) * 2
    );
    expect(lilyNext.moodValue).toBeGreaterThan(lily.rangeMin + 30);
  });
});

describe("relationship satu sumbu kedekatan", () => {
  test("label bertingkat Musuh sampai Sangat dekat", () => {
    expect(relationshipLabel(3)).toBe("Musuh");
    expect(relationshipLabel(12)).toBe("Tidak suka");
    expect(relationshipLabel(19)).toBe("Asing");
    expect(relationshipLabel(40)).toBe("Kenalan");
    expect(relationshipLabel(55)).toBe("Teman");
    expect(relationshipLabel(70)).toBe("Dekat");
    expect(relationshipLabel(85)).toBe("Sangat dekat");
    expect(relationshipLabel(19, "guarded")).toContain("jaga jarak");
  });

  test("kedekatan awal dari teks hubungan", () => {
    expect(initialCloseness({ relationship: "musuh lama" })).toBeLessThan(8);
    expect(initialCloseness({ relationship: "teman lama" })).toBe(52);
    expect(initialCloseness({ isLaura: true })).toBe(24);
  });

  test("spam pesan manis sehari tidak melonjak dari Asing ke Sangat dekat", () => {
    let current = values(24);
    for (let i = 0; i < 60; i++) {
      const next = nextPersonaState({
        profile: laura,
        current,
        userText: "sayang, kangen, makasih banyak, kamu hebat dan nyaman banget",
        hasImage: true,
        mode: "chat",
        gapHours: 0.05,
        hourWib: 20,
        chronotype: "day",
        now: NOW,
      });
      current = next;
    }
    expect(current.closeness <= 28.01).toBe(true);
    expect(relationshipLabel(current.closeness)).toBe("Asing");
  });

  test("spam pesan kasar sehari tidak langsung jadi Musuh", () => {
    let current = values(55);
    for (let i = 0; i < 60; i++) {
      current = nextPersonaState({
        profile: stable,
        current,
        userText: "bodoh, diam, benci kamu, pergi sana",
        hasImage: false,
        mode: "chat",
        gapHours: 0.05,
        hourWib: 14,
        chronotype: "day",
        now: NOW,
      });
    }
    expect(current.closeness >= 48.99).toBe(true);
    expect(relationshipLabel(current.closeness) === "Musuh").toBe(false);
  });

  test("peristiwa besar story bergerak lebih jauh, tetap dibatasi", () => {
    const next = nextPersonaState({
      profile: stable,
      current: values(40),
      userText: "aku menyelamatkan dia, memeluknya, dan berjanji tidak pergi",
      hasImage: false,
      mode: "story",
      gapHours: 1,
      hourWib: 20,
      chronotype: "day",
      now: NOW,
    });
    expect(next.closenessDelta).toBeGreaterThan(0.5);
    expect(next.closenessDelta <= 2.2).toBe(true);
  });
});

import {
  dateKeyFromDbDay,
  formatChatListTime,
  formatDayDivider,
  formatLastOnline,
  getWibParts,
} from "../lib/time";
import { computePresence } from "../lib/presence";
import { rhythmForChronotype } from "../lib/rhythm";

describe("semua waktu Asia/Jakarta UTC+7", () => {
  test("jam rawan beda hari: 17.30 UTC adalah 00.30 WIB hari berikutnya", () => {
    const now = new Date("2026-12-31T05:21:00+07:00");
    // Pesan 20.28 WIB kemarin, tersimpan UTC 13.28.
    expect(formatChatListTime("2026-12-30T13:28:00Z", now)).toBe(
      "Kemarin 20.28"
    );
    // Terakhir online 00.35 WIB hari ini, tersimpan UTC kemarin 17.35.
    expect(formatLastOnline("2026-12-30T17:35:00Z", now)).toBe(
      "Terakhir online 00.35"
    );
    expect(getWibParts(new Date("2026-12-30T17:35:00Z"))).toEqual({
      dateKey: "2026-12-31",
      hour: 0,
      minute: 35,
    });
    expect(formatDayDivider("2026-12-30T17:35:00Z", now)).toBe("Hari ini");
    expect(formatDayDivider("2026-12-30T13:28:00Z", now)).toBe("Kemarin");
  });

  test("kolom date database tidak digeser zona", () => {
    expect(dateKeyFromDbDay("2026-12-31")).toBe("2026-12-31");
    expect(dateKeyFromDbDay(new Date(Date.UTC(2026, 11, 31)))).toBe(
      "2026-12-31"
    );
  });

  test("ritme Lily memakai jam WIB, bukan UTC server", () => {
    // 18.00 UTC = 01.00 WIB hari berikutnya, jam hidup night-owl.
    const presence = computePresence(new Date("2026-12-30T18:00:00Z"), {
      personaId: "lily-tes",
      rhythm: rhythmForChronotype("night-owl", 0.9),
      forcedStatus: "offline",
      forcedUntil: new Date("2026-12-30T19:30:00Z"),
      lastAssistantAt: "2026-12-30T17:35:00Z",
    });
    expect(presence.label).toContain("00.35");
  });
});

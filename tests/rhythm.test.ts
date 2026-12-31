import { describe, expect, test } from "bun:test";
import {
  deriveRhythm,
  LAURA_RHYTHM,
  onlineProbability,
} from "@/lib/rhythm";
import { computePresence } from "@/lib/presence";

describe("ritme hidup per persona", () => {
  test("Lily yang aktif malam mendapat kurva malam tinggi siang rendah", () => {
    const rhythm = deriveRhythm({
      personality: "Pendiam, lebih hidup di malam hari, suka begadang.",
      mentalState: "Gelisah di malam hari, susah tidur, aktif malam sampai dini hari, tidur siang.",
    });
    expect(rhythm.chronotype).toBe("night-owl");
    expect(onlineProbability(rhythm, 23)).toBeGreaterThan(0.8);
    expect(onlineProbability(rhythm, 1)).toBeGreaterThan(0.8);
    expect(onlineProbability(rhythm, 10)).toBeLessThan(0.2);
    expect(onlineProbability(rhythm, 13)).toBeLessThan(0.3);
    expect(rhythm.label).toContain("malam");
  });

  test("karakter pagi mendapat kurva early-bird", () => {
    const rhythm = deriveRhythm({
      personality: "Disiplin, bangun subuh, jogging pagi, tidur awal.",
    });
    expect(rhythm.chronotype).toBe("early-bird");
    expect(onlineProbability(rhythm, 7)).toBeGreaterThan(0.8);
    expect(onlineProbability(rhythm, 23)).toBeLessThan(0.15);
  });

  test("Laura aktif siang sampai malam, tidak selalu online atau offline", () => {
    expect(onlineProbability(LAURA_RHYTHM, 10)).toBeGreaterThan(0.7);
    expect(onlineProbability(LAURA_RHYTHM, 20)).toBeGreaterThan(0.8);
    expect(onlineProbability(LAURA_RHYTHM, 3)).toBeLessThan(0.2);
    for (let hour = 0; hour < 24; hour++) {
      const p = onlineProbability(LAURA_RHYTHM, hour);
      expect(p).toBeGreaterThan(0);
      expect(p).toBeLessThan(1);
    }
  });

  test("akhir pekan kurva bergeser lebih larut", () => {
    const rhythm = deriveRhythm({ mentalState: "aktif malam, begadang" });
    expect(
      onlineProbability(rhythm, 0, { weekend: true })
    ).toBeGreaterThan(onlineProbability(rhythm, 5, { weekend: true }));
  });

  test("presence memakai ritme persona dan labelnya", () => {
    const rhythm = deriveRhythm({ mentalState: "aktif malam hari, begadang, tidur siang" });
    const presence = computePresence(new Date("2026-12-31T16:00:00Z"), {
      personaId: "lily",
      rhythm,
    });
    expect(presence.rhythmLabel).toContain("malam");
  });
});

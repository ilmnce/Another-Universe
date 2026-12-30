import { describe, expect, test } from "bun:test";
import {
  getTypingPersonality,
  planReplyBubbles,
  totalPlanMs,
} from "../lib/typing-personality";
import { fitPlanToBudget } from "../lib/chat-delivery";

function sequenceRng(values: number[]) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

describe("typing personality", () => {
  test("penanda bubble dari model dihormati", () => {
    const plan = planReplyBubbles(
      "Hah?\n[[bubble]]\nSerius itu jawabanmu?\n[[bubble]]\nYa sudah, terserah.",
      getTypingPersonality("laura"),
      sequenceRng([0.99, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5])
    );
    expect(plan.map((b) => b.content)).toEqual([
      "Hah?",
      "Serius itu jawabanmu?",
      "Ya sudah, terserah.",
    ]);
    expect(plan.every((b) => b.typingMs >= 650)).toBe(true);
  });

  test("long text serius tetap satu bubble", () => {
    const long = `${"Ini penjelasan yang cukup panjang dan utuh. ".repeat(16)}Selesai.`;
    const plan = planReplyBubbles(long, { ...getTypingPersonality("laura"), typoChance: 0 }, () => 0.01);
    expect(plan.length).toBe(1);
    expect(plan[0].content.length > 460).toBe(true);
  });

  test("tanpa penanda bisa pecah jadi multi bubble", () => {
    const plan = planReplyBubbles(
      "Eh, tunggu dulu. Kamu serius soal itu? Aku kira kamu bercanda dari tadi.",
      getTypingPersonality("laura"),
      sequenceRng([0.1, 0.99, 0.99, 0.99, 0.99, 0.5, 0.5, 0.5, 0.5, 0.5])
    );
    expect(plan.length > 1).toBe(true);
  });

  test("typo sesekali muncul dan bisa dikoreksi susulan", () => {
    const profile = { ...getTypingPersonality("laura"), typoChance: 1, correctionChance: 1 };
    const plan = planReplyBubbles(
      "Aku sudah membaca penjelasan panjang itu kemarin malam.",
      profile,
      sequenceRng([0.99, 0.1, 0.1, 0.5, 0.2, 0.5, 0.1, 0.5, 0.5, 0.5, 0.5])
    );
    expect(plan.length).toBe(2);
    expect(plan[1].isCorrection).toBe(true);
    expect(plan[1].content.length > 0).toBe(true);
  });

  test("perfeksionis mengetik lebih lama dari dingin", () => {
    const text = "Baik, aku akan memeriksanya sekali lagi dengan teliti sebelum menjawab.";
    const cold = planReplyBubbles(text, getTypingPersonality("cold"), () => 0.5);
    const perfectionist = planReplyBubbles(
      text,
      getTypingPersonality("perfectionist"),
      () => 0.5
    );
    expect(totalPlanMs(perfectionist) > totalPlanMs(cold)).toBe(true);
  });

  test("jawaban singkat satu bubble walau model memberi empat", () => {
    const plan = planReplyBubbles(
      "Iya.\n[[bubble]]\nBener.\n[[bubble]]\nUdah itu aja.\n[[bubble]]\nPaham kan.",
      { ...getTypingPersonality("laura"), typoChance: 0 },
      () => 0.5,
      { userText: "jadi bener ya?" }
    );
    expect(plan.length).toBe(1);
  });

  test("topik serius satu long text walau ada penanda", () => {
    const plan = planReplyBubbles(
      "Dengar baik-baik, ini penting dan tidak sesederhana itu.\n[[bubble]]\nAda beberapa hal yang harus kamu pahami dulu sebelum mengambil keputusan apa pun soal ini.\n[[bubble]]\nKalau kamu memaksakan sekarang, risikonya kamu sendiri yang menanggung nanti.\n[[bubble]]\nJadi pikirkan dulu pelan-pelan, baru jawab aku.",
      { ...getTypingPersonality("laura"), typoChance: 0 },
      () => 0.5,
      { userText: "jelaskan kenapa ini penting, serius" }
    );
    expect(plan.length).toBe(1);
  });

  test("reaksi kesal dua sampai tiga bubble, bukan selalu empat", () => {
    const counts = new Set<number>();
    for (const roll of [0.1, 0.4, 0.7, 0.95]) {
      const plan = planReplyBubbles(
        "Hah? Serius itu jawabanmu? Aku kira kamu bercanda dari tadi. Ya sudah, terserah kamu saja kalau begitu. Aku capek menimpali yang begitu terus.",
        { ...getTypingPersonality("laura"), typoChance: 0 },
        sequenceRng([roll, 0.99, 0.99, 0.99, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]),
        { userText: "wkwk bercanda doang" }
      );
      counts.add(plan.length);
      expect(plan.length >= 2 && plan.length <= 3).toBe(true);
    }
    expect(counts.size > 1).toBe(true);
  });

  test("rencana pengiriman dibatasi anggaran waktu", () => {
    const plan = fitPlanToBudget(
      Array.from({ length: 4 }, () => ({
        content: "x".repeat(300),
        pauseMs: 2000,
        typingMs: 4200,
      }))
    );
    expect(totalPlanMs(plan) <= 14_100).toBe(true);
  });
});

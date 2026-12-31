import { describe, expect, test } from "bun:test";
import { shouldExtractMemory } from "../lib/memory-policy";

describe("memory policy", () => {
  test("sapaan dan basa-basi pendek tidak diekstrak", () => {
    expect(shouldExtractMemory("wkwk iya")).toBe(false);
    expect(shouldExtractMemory("halo laura")).toBe(false);
    expect(shouldExtractMemory("oh gitu ya, terus gimana?")).toBe(false);
  });

  test("fakta personal diekstrak", () => {
    expect(
      shouldExtractMemory("aku tinggal di kos dekat kampus sejak tahun lalu")
    ).toBe(true);
    expect(
      shouldExtractMemory(
        "tadi dosenku bilang presentasiku minggu depan dimajukan, jadi aku harus begadang nyiapin slide-nya malam ini juga"
      )
    ).toBe(true);
  });
});

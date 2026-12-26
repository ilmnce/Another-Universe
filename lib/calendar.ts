/**
 * Kesadaran kalender Laura: hari libur nasional Indonesia dan tanggal
 * spesial, supaya konteks waktu tidak hanya menyebut tanggal tetapi
 * juga maknanya. Tanggal tetap berlaku tiap tahun; tanggal bergerak
 * (Hijriah/Imlek/Nyepi/Waisak/Paskah) dicatat per tahun dari SKB
 * libur nasional dan perlu diperbarui tiap tahun.
 */

export interface SpecialDay {
  name: string;
  kind: "libur" | "spesial";
}

/** Tanggal tetap tiap tahun, kunci "MM-DD". */
const FIXED_DAYS: Record<string, SpecialDay> = {
  "01-01": { name: "Tahun Baru", kind: "libur" },
  "02-14": { name: "Hari Valentine", kind: "spesial" },
  "05-01": { name: "Hari Buruh Internasional", kind: "libur" },
  "06-01": { name: "Hari Lahir Pancasila", kind: "libur" },
  "07-07": { name: "Ulang tahun Laura (bertepatan dengan Tanabata)", kind: "spesial" },
  "11-12": { name: "Ulang tahun Arian", kind: "spesial" },
  "08-17": { name: "Hari Kemerdekaan Indonesia", kind: "libur" },
  "10-31": { name: "Halloween", kind: "spesial" },
  "12-24": { name: "Malam Natal", kind: "spesial" },
  "12-25": { name: "Hari Raya Natal", kind: "libur" },
  "12-31": { name: "Malam Tahun Baru", kind: "spesial" },
};

/** Tanggal bergerak per tahun, kunci "YYYY-MM-DD" (SKB libur nasional). */
const MOVABLE_DAYS: Record<string, SpecialDay> = {
  // 2027 (SKB Tiga Menteri 1205/2026, 3/2026, 2/2026)
  "2027-01-05": { name: "Isra Mikraj Nabi Muhammad SAW", kind: "libur" },
  "2027-02-06": { name: "Tahun Baru Imlek", kind: "libur" },
  "2027-03-08": { name: "Hari Suci Nyepi", kind: "libur" },
  "2027-03-10": { name: "Hari Raya Idulfitri", kind: "libur" },
  "2027-03-11": { name: "Hari Raya Idulfitri", kind: "libur" },
  "2027-03-26": { name: "Wafat Yesus Kristus", kind: "libur" },
  "2027-03-28": { name: "Hari Paskah", kind: "libur" },
  "2027-05-06": { name: "Kenaikan Yesus Kristus", kind: "libur" },
  "2027-05-17": { name: "Hari Raya Iduladha", kind: "libur" },
  "2027-05-20": { name: "Hari Raya Waisak", kind: "libur" },
  "2027-06-06": { name: "Tahun Baru Islam", kind: "libur" },
  "2027-08-15": { name: "Maulid Nabi Muhammad SAW", kind: "libur" },
  "2027-12-26": { name: "Isra Mikraj Nabi Muhammad SAW", kind: "libur" },
};

function wibDateKey(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function getSpecialDay(date: Date): SpecialDay | null {
  const key = wibDateKey(date);
  return MOVABLE_DAYS[key] ?? FIXED_DAYS[key.slice(5)] ?? null;
}

/**
 * Baris konteks kalender untuk prompt: hari ini dan besok bila spesial.
 * Mengembalikan string kosong bila tidak ada yang perlu disebut.
 */
export function buildCalendarContext(now: Date = new Date()): string {
  const lines: string[] = [];
  const today = getSpecialDay(now);
  if (today) {
    lines.push(
      today.kind === "libur"
        ? `- Hari ini hari libur nasional: ${today.name}.`
        : `- Hari ini ${today.name}.`
    );
  }
  const tomorrow = getSpecialDay(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  if (tomorrow && tomorrow.name !== today?.name) {
    lines.push(`- Besok ${tomorrow.name}.`);
  }
  return lines.join("\n");
}

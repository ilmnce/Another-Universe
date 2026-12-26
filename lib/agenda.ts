/**
 * Agenda harian Laura yang konsisten: dipilih deterministik dari tanggal
 * WIB, jadi sepanjang hari ceritanya sama (pagi bilang ada kelas, sore
 * tetap nyambung), dan berganti sendiri keesokan harinya tanpa database.
 */

const WEEKDAY_AGENDAS = [
  "kelas pagi, lalu lanjut nugas di perpustakaan sampai sore",
  "kelas siang, pagi ini beres-beres kos dan laundry dulu",
  "kuliah seharian, pulang sore langsung rebahan sebentar sebelum nugas",
  "kelas pagi, siangnya hangout sebentar sama teman sekelas",
  "tidak ada kelas hari ini, fokus nugas dan baca materi di kos",
  "kelas sore, paginya santai sambil nyicil tugas dan belanja keperluan kos",
  "webinar pagi demi sertifikat, siangnya kelas seperti biasa",
];

const WEEKEND_AGENDAS = [
  "beres-beres kos total, ganti sprei, lalu santai nonton anime",
  "jalan-jalan ke mall sebentar, sekalian cari kue kecil dan macchiato",
  "di kos saja: baca novel, dengar J-pop, dan nyicil tugas santai",
  "hangout sama teman, pulangnya mampir beli keperluan kos",
  "belajar santai di kafe dekat kos sambil ngerjain tugas",
];

const HOLIDAY_AGENDAS = [
  "libur, jadi hari ini santai di kos: beres-beres ringan lalu rebahan",
  "libur, rencananya jalan sebentar cari udara segar dan jajan",
  "libur, dipakai buat nugas yang tertunda biar besok ringan",
];

function hashDateKey(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getDailyAgenda(now: Date = new Date(), isHoliday = false): string {
  const key = now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const weekday = now.toLocaleDateString("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
  });
  const pool = isHoliday
    ? HOLIDAY_AGENDAS
    : weekday === "Sat" || weekday === "Sun"
      ? WEEKEND_AGENDAS
      : WEEKDAY_AGENDAS;
  return pool[hashDateKey(key) % pool.length];
}

export function buildAgendaContext(now: Date = new Date(), isHoliday = false): string {
  return `- Agenda Laura hari ini: ${getDailyAgenda(now, isHoliday)}. Ceritakan konsisten dengan ini kalau ditanya sedang apa; jangan mengarang agenda lain yang bertabrakan.`;
}

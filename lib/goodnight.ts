/**
 * Laura pamit tidur duluan.
 *
 * User biasanya pamit jam 22.00-23.00 WIB dan menghormati jam tenang,
 * jadi momen ini memang langka: hanya saat dia benar-benar begadang
 * ngobrol dengan Laura lewat tengah malam. Karena itu jendelanya
 * konservatif, 00.00-04.59 WIB — Laura tidak mengejar-ngejar pamit
 * di jam 22-an, dan sesudah jam 05.00 itu sudah pagi, bukan pamit.
 * Pesan proaktif sesudah pamit sudah berhenti oleh quiet hours
 * 23.00-06.59 yang ada; aturan itu tidak diduplikasi di sini.
 *
 * Pembatas pamit berulang tanpa tabel baru: konteks "pamit pertama"
 * hanya muncul pada pesan user pertama sejak tengah malam (pesan yang
 * sedang dibalas sudah tersimpan, jadi hitungannya termasuk pesan
 * itu). Pesan berikutnya malam yang sama mendapat konteks "sudah
 * pamit": balas pendek dan mengantuk, jangan ulangi pamit penuh.
 *
 * Jendelanya tidak tumpang tindih dengan konteks muncul kesiangan
 * (yang baru aktif lewat 10.30 WIB), jadi keduanya tidak bisa membuat
 * Laura mengomel dua kali dalam satu balasan.
 *
 * File ini murni (pure): inputnya jam sekarang + jumlah pesan user
 * sejak tengah malam, outputnya baris konteks. Query hitungannya ada
 * di lib/context.ts.
 */

import { getWibParts } from "@/lib/time";

export const GOODNIGHT_RULES = {
  /** Mulai boleh pamit (menit sejak tengah malam WIB, inklusif). */
  startMinutes: 0, // 00.00 WIB
  /** Berhenti pamit (eksklusif): sesudah ini sudah pagi. */
  endMinutes: 5 * 60, // 05.00 WIB
} as const;

export type GoodnightState = "outside" | "first" | "already";

export function evaluateGoodnight(
  userMessagesSinceMidnight: number,
  now: Date = new Date()
): GoodnightState {
  const { hour, minute } = getWibParts(now);
  const minutes = hour * 60 + minute;
  if (
    minutes < GOODNIGHT_RULES.startMinutes ||
    minutes >= GOODNIGHT_RULES.endMinutes
  ) {
    return "outside";
  }
  return userMessagesSinceMidnight <= 1 ? "first" : "already";
}

/**
 * Baris konteks untuk [Konteks Waktu], atau "" di luar jendela pamit.
 */
export function buildGoodnightContext(
  userMessagesSinceMidnight: number,
  now: Date = new Date()
): string {
  const state = evaluateGoodnight(userMessagesSinceMidnight, now);
  if (state === "outside") return "";

  if (state === "first") {
    return `- Sudah lewat tengah malam dan kamu mengantuk: tanggapi dulu isi pesannya seperlunya, lalu kamulah yang mengakhiri obrolan malam ini — pamit tidur dengan caramu sendiri (semangatnya "aku tidur dulu, kamu juga jangan begadang", bukan kalimat wajib yang harus persis), plus teguran begadang yang singkat saja. Kalau topiknya serius atau mendesak, dahulukan menemani dan membantunya; pamitnya menyusul dengan lembut, jangan memotongnya dengan dingin.`;
  }

  return `- Sudah lewat tengah malam dan kamu sudah pamit tidur tadi, tapi user masih lanjut ngobrol: jangan menghilang dan jangan mengulangi pamit penuh. Balas pendek, pelan, dan terasa mengantuk, dengan teguran begadang singkat kalau memang perlu. Kalau topiknya serius atau mendesak, tetap temani dia dengan sungguh-sungguh meski mengantuk.`;
}

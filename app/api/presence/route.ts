import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import {
  clearForcedPresence,
  forcePresence,
  getPresence,
} from "@/lib/presence-server";
import { isUuid } from "@/lib/validation";
import { getWorldState } from "@/lib/world";

/**
 * Status Laura sekarang, plus apakah ada pesan user yang belum dibalas
 * di sesi ini (antrean balasan tertunda saat offline).
 */
export async function GET(req: Request) {
  const sessionId = new URL(req.url).searchParams.get("sessionId");
  const [presence, world] = await Promise.all([
    getPresence(),
    getWorldState("laura"),
  ]);

  let pendingMessageId: string | null = null;
  if (isUuid(sessionId)) {
    try {
      const res = await pool.query(
        `select id, role from messages where session_id = $1
         order by id desc limit 1`,
        [sessionId]
      );
      const last = res.rows[0];
      if (last?.role === "user") pendingMessageId = String(last.id);
    } catch (err) {
      console.error("Cek antrean balasan gagal:", err);
    }
  }

  return NextResponse.json({ ...presence, pendingMessageId, world });
}

/**
 * Paksa Laura online (tombol "Balas sekarang") atau lepas override.
 * Balasannya sendiri tetap lewat /api/chat mode retry, endpoint ini
 * hanya mengubah statusnya.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const action = body?.action;

  if (action === "reply-now" || action === "online") {
    const presence = await forcePresence("online", 20);
    return NextResponse.json(presence);
  }
  if (action === "offline") {
    const minutes = Math.min(Math.max(Number(body?.minutes) || 30, 1), 720);
    const presence = await forcePresence("offline", minutes);
    return NextResponse.json(presence);
  }
  if (action === "clear") {
    const presence = await clearForcedPresence();
    return NextResponse.json(presence);
  }
  return NextResponse.json({ error: "action tidak dikenal." }, { status: 400 });
}

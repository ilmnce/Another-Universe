import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import {
  clearForcedPresence,
  forcePresence,
  getPresence,
} from "@/lib/presence-server";
import { isUuid } from "@/lib/validation";
import { getWorldState } from "@/lib/world";
import { getCurrentUser } from "@/lib/current-user";
import { getCharacter } from "@/lib/characters";


/**
 * Status persona sekarang, plus apakah ada pesan user yang belum dibalas
 * di sesi ini (antrean balasan tertunda saat offline).
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const sessionId = params.get("sessionId");
  const persona = params.get("persona") || "laura";
  const character = await getCharacter(user.id, persona);
  if (!character) {
    return NextResponse.json({ error: "Karakter tidak ditemukan." }, { status: 404 });
  }
  const [presence, world] = await Promise.all([
    getPresence(user.id, character.id, character.rhythm),
    getWorldState(user.id, character.id),
  ]);

  let pendingMessageId: string | null = null;
  if (isUuid(sessionId)) {
    try {
      const res = await pool.query(
        `select m.id, m.role from messages m join sessions s on s.id = m.session_id where m.session_id = $1 and s.user_id = $2
         order by m.id desc limit 1`,
        [sessionId, user.id]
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
 * Paksa persona online (tombol "Balas sekarang") atau lepas override.
 * Balasannya sendiri tetap lewat /api/chat mode retry, endpoint ini
 * hanya mengubah statusnya.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const action = body?.action;
  const persona = typeof body?.persona === "string" && body.persona ? body.persona : "laura";
  const character = await getCharacter(user.id, persona);
  if (!character) {
    return NextResponse.json({ error: "Karakter tidak ditemukan." }, { status: 404 });
  }

  if (action === "reply-now" || action === "online") {
    const presence = await forcePresence(user.id, "online", 20, character.id);
    return NextResponse.json(presence);
  }
  if (action === "offline") {
    const minutes = Math.min(Math.max(Number(body?.minutes) || 30, 1), 720);
    const presence = await forcePresence(user.id, "offline", minutes, character.id);
    return NextResponse.json(presence);
  }
  if (action === "clear") {
    const presence = await clearForcedPresence(user.id, character.id);
    return NextResponse.json(presence);
  }
  return NextResponse.json({ error: "action tidak dikenal." }, { status: 400 });
}

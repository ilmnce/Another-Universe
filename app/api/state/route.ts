import { NextResponse } from "next/server";
import {
  getRelationshipState,
  publicRelationshipState,
} from "@/lib/relationship";
import { getCharacter } from "@/lib/characters";
import { getLatestSessionSummary, getSessionSummary } from "@/lib/summary";
import { isUuid } from "@/lib/validation";
import { getCurrentUser } from "@/lib/current-user";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");
  const persona = url.searchParams.get("persona") || "laura";
  const character = await getCharacter(user.id, persona);
  if (!character) {
    return NextResponse.json(
      { error: "Karakter tidak ditemukan." },
      { status: 404 }
    );
  }
  const [state, summary] = await Promise.all([
    getRelationshipState(user.id, character.id, character),
    isUuid(sessionId)
      ? getSessionSummary(user.id, sessionId)
      : getLatestSessionSummary(user.id),
  ]);
  return NextResponse.json({ ...publicRelationshipState(state), summary });
}

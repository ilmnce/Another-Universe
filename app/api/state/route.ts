import { NextResponse } from "next/server";
import { getRelationshipState } from "@/lib/relationship";
import { getLatestSessionSummary, getSessionSummary } from "@/lib/summary";
import { isUuid } from "@/lib/validation";
import { getCurrentUser } from "@/lib/current-user";


export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const sessionId = new URL(req.url).searchParams.get("sessionId");
  const [state, summary] = await Promise.all([
    getRelationshipState(user.id),
    // Inspector tahu sesi yang sedang dibuka; ringkasannya harus
    // milik sesi itu, bukan sesi lain yang lebih baru beraktivitas.
    isUuid(sessionId)
      ? getSessionSummary(user.id, sessionId)
      : getLatestSessionSummary(user.id),
  ]);
  return NextResponse.json({ ...state, summary });
}

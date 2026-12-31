import { NextRequest, NextResponse } from "next/server";
import { dateKeyFromDbDay } from "@/lib/time";
import { pool } from "@/lib/db";
import { getCurrentUser } from "@/lib/current-user";
import { ensureCharacterTables } from "@/lib/characters";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  try {
    await ensureCharacterTables();
    const sessionId = req.nextUrl.searchParams.get("sessionId");
    let personaId: string | null = null;
    if (sessionId) {
      const session = await pool.query(
        `SELECT coalesce(persona_id, 'laura') AS persona_id
         FROM sessions WHERE id = $1 AND user_id = $2`,
        [sessionId, user.id]
      );
      if (session.rows.length === 0) {
        return NextResponse.json({ memories: [] });
      }
      personaId = session.rows[0].persona_id;
    }

    const [facts, daily] = await Promise.all([
      pool.query(
        `SELECT category, key, content, updated_at
         FROM user_memories
         WHERE user_id = $1
         ORDER BY updated_at DESC
         LIMIT 30`,
        [user.id]
      ),
      pool.query(
        `SELECT persona_id, day, summary
         FROM persona_memories
         WHERE user_id = $1 AND ($2::text IS NULL OR persona_id = $2)
         ORDER BY day DESC
         LIMIT 14`,
        [user.id, personaId]
      ),
    ]);

    const memories = [
      ...daily.rows.map((r) => ({
        category: `memori harian ${dateKeyFromDbDay(r.day)}`,
        key: `${r.persona_id}-${dateKeyFromDbDay(r.day)}`,
        content: r.summary,
      })),
      ...facts.rows.map((r) => ({
        category: r.category,
        key: r.key,
        content: r.content,
      })),
    ];

    return NextResponse.json({ memories });
  } catch (err) {
    console.error("Failed to fetch user memories:", err);
    return NextResponse.json({ memories: [] }, { status: 200 });
  }
}

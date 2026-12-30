import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCurrentUser } from "@/lib/current-user";


export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  try {
    const result = await pool.query(
      `SELECT category, key, content
       FROM user_memories
       WHERE user_id = $1
       ORDER BY category, key
       LIMIT 30`,
      [user.id]
    );

    return NextResponse.json({ memories: result.rows });
  } catch (err) {
    console.error("Failed to fetch user memories:", err);
    return NextResponse.json({ memories: [] }, { status: 200 });
  }
}

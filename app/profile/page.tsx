import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { pool } from "@/lib/db";
import { SESSION_COOKIE, parseSessionToken } from "@/lib/auth";
import { ProfileClient } from "@/components/app/ProfileClient";

async function loadStats() {
  try {
    const counts = await pool.query(
      `select
         (select count(*)::int from sessions) as session_count,
         (select count(*)::int from messages) as message_count,
         (select count(*)::int from user_memories) as memory_count`
    );
    const row = counts.rows[0] ?? {};
    return {
      sessionCount: row.session_count ?? 0,
      messageCount: row.message_count ?? 0,
      memoryCount: row.memory_count ?? 0,
    };
  } catch (err) {
    console.error("Statistik profile gagal dimuat:", err);
    return { sessionCount: 0, messageCount: 0, memoryCount: 0 };
  }
}

async function ProfileData() {
  await connection();
  const stats = await loadStats();
  const store = await cookies();
  const user = parseSessionToken(store.get(SESSION_COOKIE)?.value);
  return <ProfileClient {...stats} authUsername={user?.username ?? null} />;
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center pb-24">
          <p className="au-mono-label animate-pulse text-[11px] text-zinc-500">
            Profile
          </p>
        </main>
      }
    >
      <ProfileData />
    </Suspense>
  );
}

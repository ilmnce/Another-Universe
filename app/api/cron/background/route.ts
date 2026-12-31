import { NextResponse } from "next/server";
import { ai, LLM_MODEL } from "@/lib/ai";
import { pool } from "@/lib/db";
import { ensureOwnership } from "@/lib/ownership";
import { getPresence } from "@/lib/presence-server";
import { getCharacter, buildCharacterPrompt } from "@/lib/characters";
import { maybeDailyCompact, getPersonaMemoryContext, getTranscriptContext } from "@/lib/compact";
import { getPersonalityMedian, getPersonalityMedianContext } from "@/lib/personality-median";
import { getRelationshipState, buildRelationshipContext, updateRelationshipAfterTurn } from "@/lib/relationship";
import { buildTimeContext, getUserMemoryContext } from "@/lib/context";
import { getSessionSummary, buildSummaryContext } from "@/lib/summary";
import { buildChatWorldContext, extractLocationMarker, getWorldState, setWorldLocation, touchWorldState } from "@/lib/world";
import { buildTypingInstruction, getTypingPersonality } from "@/lib/typing-personality";
import { sendPushToAll } from "@/lib/push";

export const maxDuration = 60;

/**
 * Pemroses latar Another Universe, dipanggil worker eksternal
 * (mesin Instabox) tiap lima menit lewat HTTPS.
 *
 * Tugasnya tiga, semuanya idempoten dan aman dipanggil berulang:
 * 1. Balas antrean offline: sesi chat persona yang pesan terakhirnya
 *    dari user dan statusnya sekarang online menurut ritmenya.
 * 2. Compact transcript dan ringkasan harian yang jatuh tempo.
 * 3. Perbarui median personalitas bila jatuh tempo.
 * Semua per user dan per karakter, sesuai pemisahan kepemilikan.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const expected = process.env.CRON_SECRET
    ? `Bearer ${process.env.CRON_SECRET}`
    : null;
  if (!expected || auth !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = {
    ok: true,
    queuedReplies: 0,
    queuedSkippedOffline: 0,
    compactedPairs: 0,
    medianChecked: 0,
    errors: 0,
  };

  try {
    await ensureOwnership();

    // Pasangan user dan persona yang punya sesi, untuk compact dan median.
    const pairs = await pool.query(
      `select distinct s.user_id, coalesce(s.persona_id, 'laura') as persona_id
       from sessions s
       where s.user_id is not null
       limit 100`
    );
    for (const row of pairs.rows) {
      try {
        await maybeDailyCompact(row.user_id, row.persona_id);
        result.compactedPairs += 1;
        await getPersonalityMedian(row.user_id, row.persona_id);
        result.medianChecked += 1;
      } catch (err) {
        result.errors += 1;
        console.error("Background compact/median gagal:", err);
      }
    }

    // Antrean offline: sesi chat semua persona, pesan terakhir dari
    // user, belum dibalas, dihormati ritme hidup masing masing.
    const queued = await pool.query(
      `select s.id as session_id, s.user_id, coalesce(s.persona_id, 'laura') as persona_id, m.id as message_id, m.content
       from sessions s
       join lateral (
         select id, role, content from messages
         where session_id = s.id
         order by id desc
         limit 1
       ) m on true
       where coalesce(s.mode, 'chat') = 'chat'
         and s.user_id is not null
         and m.role = 'user'
       order by m.id asc
       limit 10`
    );

    for (const row of queued.rows) {
      try {
        const presence = await getPresence(row.user_id, row.persona_id);
        if (presence.status !== "online") {
          result.queuedSkippedOffline += 1;
          continue;
        }
        const replied = await replyToQueued(row.user_id, row.session_id, row.message_id, row.persona_id);
        if (replied) result.queuedReplies += 1;
      } catch (err) {
        result.errors += 1;
        console.error("Background antrean gagal:", err);
      }
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Background cron error:", err);
    return NextResponse.json({ error: "Cron failed" }, { status: 500 });
  }
}

async function replyToQueued(
  userId: string,
  sessionId: string,
  messageId: unknown,
  personaId = "laura"
): Promise<boolean> {
  // Kunci per sesi selama generate, supaya panggilan worker yang
  // tumpang tindih tidak membalas pesan yang sama dua kali.
  const client = await pool.connect();
  try {
    const lock = await client.query(
      "select pg_try_advisory_lock(hashtext($1)) as locked",
      [`background-reply:${sessionId}`]
    );
    if (!lock.rows[0]?.locked) return false;
    try {
      // Periksa ulang di dalam kunci: pesan terakhir masih pesan
      // antrean yang sama dan belum ada balasan sesudahnya.
      const last = await client.query(
        `select id, role, content from messages
         where session_id = $1 order by id desc limit 1`,
        [sessionId]
      );
      const lastRow = last.rows[0];
      if (!lastRow || lastRow.role !== "user" || String(lastRow.id) !== String(messageId)) {
        return false;
      }
      const cleanMessage = String(lastRow.content ?? "");

      const character = await getCharacter(userId, personaId);
      if (!character) return false;

      const historyRes = await client.query(
        `select role, content from (
           select id, role, content from messages
           where session_id = $1
           order by id desc
           limit 20
         ) sub order by id asc`,
        [sessionId]
      );
      const contents = historyRes.rows.map(
        (m: { role: string; content: string }) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })
      );

      const [relState, userContext, sessionSummary, world, memoryContext, transcriptContext, medianContext] =
        await Promise.all([
          getRelationshipState(userId, character.id, character),
          getUserMemoryContext(userId),
          getSessionSummary(userId, sessionId),
          getWorldState(userId, character.id),
          getPersonaMemoryContext(userId, character.id),
          getTranscriptContext(userId, character.id, cleanMessage),
          getPersonalityMedianContext(userId, character.id),
        ]);
      const timeContext = await buildTimeContext(userId, null);
      const systemInstruction = `${buildCharacterPrompt(character)}${userContext}${memoryContext}${transcriptContext}${medianContext}\n${timeContext}\n${buildRelationshipContext(relState)}\n${buildSummaryContext(sessionSummary)}\n${buildChatWorldContext(world)}\n${buildTypingInstruction(getTypingPersonality(character.id))}`;

      const aiRes = await ai.models.generateContent({
        model: LLM_MODEL,
        contents,
        config: { systemInstruction, temperature: 0.9 },
      });
      let text = aiRes.text?.trim() ?? "";
      if (!text) return false;

      const extracted = extractLocationMarker(text);
      text = extracted.text || text;
      if (extracted.location) {
        await setWorldLocation(userId, extracted.location, "chat", character.id).catch(() => null);
      } else if (world.known) {
        await touchWorldState(userId, character.id).catch(() => null);
      }

      // Simpan sebagai bubble terpisah bila model memakai penanda
      // pemisah yang sama dengan jalur chat biasa.
      const bubbles = text
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean)
        .slice(0, 4);
      for (const bubble of bubbles.length ? bubbles : [text]) {
        await client.query(
          "insert into messages (session_id, role, content) values ($1, 'assistant', $2)",
          [sessionId, bubble]
        );
      }

      await updateRelationshipAfterTurn(userId, character.id, {
        userText: cleanMessage,
        hasImage: false,
        lastInteractionAt: relState.lastInteractionAt,
        closeness: relState.closeness,
        mood: relState.mood,
        character,
        mode: "chat",
        state: relState,
      }).catch(() => null);

      await sendPushToAll(userId, {
        title: character.fullName.split(" ")[0] || "Laura",
        body: text.slice(0, 140),
        url: "/",
      }).catch(() => null);

      return true;
    } finally {
      await client
        .query("select pg_advisory_unlock(hashtext($1))", [
          `background-reply:${sessionId}`,
        ])
        .catch(() => null);
    }
  } finally {
    client.release();
  }
}

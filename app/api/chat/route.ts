import { ai, LLM_MODEL } from "@/lib/ai";
import { after } from "next/server";
import { pool } from "@/lib/db";
import {
  getRelationshipState,
  buildRelationshipContext,
  updateRelationshipAfterTurn,
} from "@/lib/relationship";
import { buildCharacterPrompt, getCharacter, LILY_EXPERIMENTAL_ID } from "@/lib/characters";
import { getPersonaMemoryContext,
  getTranscriptContext, maybeDailyCompact } from "@/lib/compact";
import { buildTimeContext, getUserMemoryContext } from "@/lib/context";
import { getMcContextFromCookies } from "@/lib/user-profile";
import { getPersonalityMedianContext } from "@/lib/personality-median";
import { extractAndSaveUserMemories } from "@/lib/memory-extractor";
import { downloadStorageImage } from "@/lib/storage";
import { maybeAutoTitleSession } from "@/lib/sessions";
import {
  isStoragePathForSession,
  isUuid,
  MAX_IMAGE_DATA_URL_CHARS,
  MAX_MESSAGE_CHARS,
} from "@/lib/validation";
import {
  buildSummaryContext,
  getSessionSummary,
  maybeUpdateSessionSummary,
} from "@/lib/summary";
import { forcePresence, getPresence } from "@/lib/presence-server";
import { buildTypingInstruction, getTypingPersonality } from "@/lib/typing-personality";
import { CHAT_DELIVERY_HEADERS, deliverReplyStream } from "@/lib/chat-delivery";
import {
  buildLilySabotageReply,
  consumeLilySabotage,
  maybeArmLilySabotage,
} from "@/lib/lily-sabotage";
import {
  buildChatWorldContext,
  extractLocationMarker,
  getWorldState,
  setWorldLocation,
  touchWorldState,
} from "@/lib/world";
import { getCurrentUser } from "@/lib/current-user";
import { sessionExists } from "@/lib/sessions";


type ParsedImage = { mimeType: string; base64: string };

function parseImageDataUrl(dataUrl: unknown): ParsedImage | null {
  if (typeof dataUrl !== "string") return null;
  if (dataUrl.length > MAX_IMAGE_DATA_URL_CHARS) return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  const mimeType =
    match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  return { mimeType, base64: match[2] };
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: "Belum login." }, { status: 401 });
    
    const {
      sessionId,
      message,
      imageData,
      storagePath,
      retry,
      retryMessageId,
      persona,
    } = await req.json();
    const character = await getCharacter(
      user.id,
      typeof persona === "string" && persona ? persona : "laura"
    );
    if (!character) {
      return Response.json({ error: "Karakter tidak ditemukan." }, { status: 404 });
    }
    if (!character.chatUnlocked) {
      return Response.json(
        {
          error: `${character.fullName} belum bisa dichat. Selesaikan satu event Story Mode dulu.`,
          locked: true,
        },
        { status: 403 }
      );
    }
    await maybeDailyCompact(user.id, character.id);

    if (!isUuid(sessionId)) {
      return Response.json(
        { error: "sessionId tidak valid." },
        { status: 400 }
      );
    }
    if (!(await sessionExists(user.id, sessionId))) {
      return Response.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
    }

    if (typeof message === "string" && message.length > MAX_MESSAGE_CHARS) {
      return Response.json(
        { error: `Pesan terlalu panjang (maksimal ${MAX_MESSAGE_CHARS} karakter).` },
        { status: 413 }
      );
    }

    if (
      typeof imageData === "string" &&
      imageData.length > MAX_IMAGE_DATA_URL_CHARS
    ) {
      return Response.json(
        { error: "Gambar terlalu besar." },
        { status: 413 }
      );
    }

    // storagePath dari client hanya boleh menunjuk folder sesi ini
    // sendiri; selain itu tolak, jangan diam-diam diunduh.
    if (
      storagePath !== undefined &&
      storagePath !== null &&
      storagePath !== "" &&
      !isStoragePathForSession(storagePath, sessionId)
    ) {
      return Response.json(
        { error: "storagePath tidak valid untuk sesi ini." },
        { status: 400 }
      );
    }

    let cleanMessage = typeof message === "string" ? message.trim() : "";
    let parsedImage =
      parseImageDataUrl(imageData) ??
      (typeof storagePath === "string" && storagePath
        ? await downloadStorageImage(storagePath)
        : null);

    // Retry balasan yang gagal: kalau pesan user-nya sudah tersimpan,
    // pakai ulang baris itu — jangan insert duplikat. Isi pesan dan
    // fotonya diambil dari database/storage, bukan dari kiriman client
    // (imageUrl di client bisa berupa signed URL yang tidak bisa
    // di-parse sebagai data URL).
    const isRetry =
      retry === true &&
      (typeof retryMessageId === "string" || typeof retryMessageId === "number") &&
      String(retryMessageId).length > 0;

    let existingRetry: {
      id: unknown;
      content: string;
      image_url: string | null;
    } | null = null;

    if (isRetry) {
      const existingRes = await pool.query(
        `select id, content, image_url from messages
         where id = $1 and session_id = $2 and role = 'user'
         limit 1`,
        [retryMessageId, sessionId]
      );
      existingRetry = existingRes.rows[0] ?? null;
      if (!existingRetry) {
        return Response.json(
          { error: "Pesan yang mau di-retry tidak ditemukan." },
          { status: 404 }
        );
      }
      cleanMessage =
        existingRetry.content === "[Mengirim foto]" ? "" : existingRetry.content;
      if (existingRetry.image_url) {
        parsedImage =
          (await downloadStorageImage(existingRetry.image_url)) ?? parsedImage;
      }
    }

    if (!existingRetry && !cleanMessage && !parsedImage) {
      return Response.json(
        { error: "sessionId dan message atau gambar wajib diisi." },
        { status: 400 }
      );
    }

    const dbContent = cleanMessage || "[Mengirim foto]";
    const dbImageUrl = typeof storagePath === "string" && storagePath ? storagePath : null;

    // Ambil waktu pesan user sebelumnya (sebelum pesan ini) untuk
    // konteks jeda waktu. Pada retry, "sebelumnya" berarti sebelum
    // pesan yang di-retry, bukan pesan itu sendiri.
    const prevUserRes = existingRetry
      ? await pool.query(
          `select created_at from messages
           where session_id = $1 and role = 'user' and id < $2
           order by id desc
           limit 1`,
          [sessionId, existingRetry.id]
        )
      : await pool.query(
          `select created_at from messages
           where session_id = $1 and role = 'user'
           order by id desc
           limit 1`,
          [sessionId]
        );

    const lastUserMessageCreatedAt: Date | string | null =
      prevUserRes.rows[0]?.created_at ?? null;

    let userMessageId: unknown;
    if (existingRetry) {
      userMessageId = existingRetry.id;
    } else {
      const insertedUser = await pool.query(
        `insert into messages (session_id, role, content, image_url)
         values ($1, 'user', $2, $3) returning id`,
        [sessionId, dbContent, dbImageUrl]
      );
      userMessageId = insertedUser.rows[0]?.id;
      // Sesi baru berjudul bawaan: ganti dengan potongan pesan pertama.
      if (cleanMessage) {
        await maybeAutoTitleSession(user.id, sessionId, cleanMessage);
      }
    }

    // Dynamic status: saat persona offline, pesan tetap tersimpan dan
    // masuk antrean. Balasan dibuat nanti saat dia online lagi (client
    // memicu mode retry) atau saat user menekan "Balas sekarang",
    // yang juga lewat mode retry dan memaksa status online.
    if (existingRetry) {
      await forcePresence(user.id, "online", 20, character.id).catch(() => null);
    } else {
      const presence = await getPresence(user.id, character.id, character.rhythm);
      if (presence.status === "offline") {
        return Response.json(
          {
            queued: true,
            userMessageId: userMessageId ? String(userMessageId) : null,
            presence,
          },
          { status: 202 }
        );
      }
      // Lagi ngobrol: tahan status online sebentar supaya tidak
      // putus di tengah percakapan gara ganti blok jadwal.
      await forcePresence(user.id, "online", 15, character.id).catch(() => null);
    }

    // Lily Experimental bisa menyerobot balasan persona lain untuk satu pesan.
    if (!existingRetry && character.id !== LILY_EXPERIMENTAL_ID) {
      const sabotage = await consumeLilySabotage(user.id, character.id);
      if (sabotage) {
        const hijackReply = buildLilySabotageReply(character.fullName);
        const hijackStream = deliverReplyStream({
          sessionId,
          rawReply: hijackReply,
          personaId: LILY_EXPERIMENTAL_ID,
          userText: cleanMessage,
          onDelivered: async () => {
            await forcePresence(
              user.id,
              "online",
              15,
              LILY_EXPERIMENTAL_ID
            ).catch(() => null);
          },
        });
        return new Response(hijackStream, {
          headers: {
            ...CHAT_DELIVERY_HEADERS,
            ...(userMessageId
              ? { "X-User-Message-Id": String(userMessageId) }
              : {}),
          },
        });
      }
    }

    // Pada retry, trigger pause tidak diterapkan ulang: pesan aslinya
    // sudah pernah memicunya, dan retry bukan pesan baru dari user.
    const lower = existingRetry ? "" : cleanMessage.toLowerCase();

    const pauseTriggers: { words: string[]; hours: number }[] = [
      { words: ["selamat tidur"], hours: 8 },
      { words: ["lagi di jalan", "lagi otw", "lagi sibuk, lagi kelas"], hours: 3 },
    ];

    const resumeWords = ["aku kembali"];

    if (resumeWords.some((w) => lower.includes(w))) {
      await pool.query(
        `update relationship_state set proactive_paused_until = null where user_id = $1 and persona_id = $2`, [user.id, character.id]
      );
    } else {
      const matched = pauseTriggers.find((t) => t.words.some((w) => lower.includes(w)));
      if (matched) {
        await pool.query(
          `update relationship_state
           set proactive_paused_until = now() + ($1 || ' hours')::interval
           where user_id = $2 and persona_id = $3`,
          [matched.hours, user.id, character.id]
        );
      }
    }


    const historyRes = existingRetry
      ? await pool.query(
          `select role, content, image_url from (
             select id, role, content, image_url from messages
             where session_id = $1 and id <= $2
             order by id desc
             limit 20
           ) sub order by id asc`,
          [sessionId, existingRetry.id]
        )
      : await pool.query(
          `select role, content, image_url from (
             select id, role, content, image_url from messages
             where session_id = $1
             order by id desc
             limit 20
           ) sub order by id asc`,
          [sessionId]
        );

    const contents = historyRes.rows.map(
      (m: { role: string; content: string; image_url: string | null }, idx: number) => {
        const isLastUser =
          idx === historyRes.rows.length - 1 && m.role === "user";

        if (!isLastUser || !parsedImage) {
          const historyText =
            m.role === "user" && m.image_url
              ? `${m.content}\n[Catatan: user melampirkan foto pada pesan ini]`
              : m.content;

          return {
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: historyText }],
          };
        }

        const parts: Array<
          { text: string } | { inlineData: { mimeType: string; data: string } }
        > = [{ text: cleanMessage || "Tolong lihat foto ini." }];

        parts.push({
          inlineData: {
            mimeType: parsedImage.mimeType,
            data: parsedImage.base64,
          },
        });

        return { role: "user", parts };
      }
    );

    const [relState, userContext, sessionSummary, world, memoryContext, transcriptContext, mcContext, medianContext] =
      await Promise.all([
      getRelationshipState(user.id, character.id, character),
      getUserMemoryContext(user.id),
      getSessionSummary(user.id, sessionId),
        getWorldState(user.id, character.id),
        getPersonaMemoryContext(user.id, character.id),
        getTranscriptContext(user.id, character.id, cleanMessage),
        getMcContextFromCookies(),
        getPersonalityMedianContext(user.id, character.id),
      ]);
    // Pesan user barusan sudah tersimpan di atas, jadi penilaian pola
    // muncul kesiangan bisa melihatnya sebagai kemunculan hari ini,
    // dan hitungan pesan sejak tengah malam untuk pamit tidur
    // termasuk pesan ini.
    const timeContext = await buildTimeContext(user.id, lastUserMessageCreatedAt, {
      includeLateAppearance: true,
      includeGoodnight: true,
    });
    const relationshipContext = buildRelationshipContext(relState);
    const summaryContext = buildSummaryContext(sessionSummary);
    const systemInstruction = `${buildCharacterPrompt(character)}${character.id === "laura" ? userContext : ""}${mcContext}${memoryContext}${transcriptContext}${medianContext}\n${timeContext}\n${relationshipContext}\n${summaryContext}\n${buildChatWorldContext(world)}\n${buildTypingInstruction(getTypingPersonality(character.id))}`;

    const stream = await ai.models.generateContentStream({
      model: LLM_MODEL,
      contents,
      config: {
        systemInstruction,
        temperature: 0.9,
      },
    });

    let fullReply = "";

    // Pekerjaan latar (ekstraksi memori + ringkasan sesi) dijalankan lewat
    // after() supaya tidak memperlambat streaming dan tidak gampang
    // terpotong saat response selesai — beda dengan promise "void" lama.
    // after() didaftarkan sekarang, tapi menunggu stream selesai lewat
    // promise ini karena balasan lengkap baru diketahui di akhir stream.
    let resolveReply!: (reply: string) => void;
    const replyDone = new Promise<string>((resolve) => {
      resolveReply = resolve;
    });

    after(async () => {
      const reply = await replyDone;
      if (!reply.trim()) return;
      await Promise.allSettled([
        extractAndSaveUserMemories(user.id, {
          userText: cleanMessage,
          assistantReply: reply,
        }),
        maybeUpdateSessionSummary(user.id, sessionId),
      ]);
    });

    // Kumpulkan balasan model dulu, lalu kirim sebagai bubble
    // terpisah dengan jeda mengetik sesuai personalitas Laura.
    for await (const chunk of stream) {
      if (chunk.text) fullReply += chunk.text;
    }

    if (!fullReply.trim()) {
      resolveReply("");
      return Response.json(
        { error: "Gagal mengambil balasan dari AI." },
        { status: 502 }
      );
    }

    // Penanda lokasi tersembunyi: kalau Laura memberitahu atau
    // berpindah tempat lewat chat, state dunia terupdate dan
    // penandanya tidak pernah tampil ke user.
    const extracted = extractLocationMarker(fullReply);
    fullReply = extracted.text || fullReply;
    if (extracted.location) {
      await setWorldLocation(user.id, extracted.location, "chat", character.id).catch(
        () => null
      );
    } else if (world.known) {
      await touchWorldState(user.id, character.id);
    }

    const readable = deliverReplyStream({
      sessionId,
      rawReply: fullReply,
      personaId: character.id,
      userText: cleanMessage,
      onDelivered: async (joinedReply) => {
        await updateRelationshipAfterTurn(user.id, character.id, {
          userText: cleanMessage,
          hasImage: Boolean(parsedImage),
          lastInteractionAt: relState.lastInteractionAt,
          closeness: relState.closeness,
          mood: relState.mood,
          character,
          mode: "chat",
          state: relState,
        });
        if (character.id === LILY_EXPERIMENTAL_ID) {
          await maybeArmLilySabotage(user.id, {
            userText: cleanMessage,
            closeness: relState.closeness,
          });
        }
        resolveReply(joinedReply);
      },
    });

    return new Response(readable, {
      headers: {
        ...CHAT_DELIVERY_HEADERS,
        ...(userMessageId ? { "X-User-Message-Id": String(userMessageId) } : {}),
      },
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return Response.json(
      { error: "Gagal mengambil balasan dari AI." },
      { status: 500 }
    );
  }
}

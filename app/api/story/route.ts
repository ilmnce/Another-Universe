import { NextResponse } from "next/server";
import { ai, createResponse, LLM_MODEL } from "@/lib/ai";
import { pool } from "@/lib/db";
import { buildCharacterPrompt, getCharacter, isChatOnlyCharacter, unlockCharacterChat, type AiCharacter } from "@/lib/characters";
import { getPersonaMemoryContext,
  getTranscriptContext, maybeDailyCompact } from "@/lib/compact";
import { OMNI_DIRECTOR_PROMPT } from "@/lib/prompts/omni-director";
import { buildTimeContext, getUserMemoryContext } from "@/lib/context";
import { getMcContextFromCookies } from "@/lib/user-profile";
import {
  buildRelationshipContext,
  getRelationshipState,
  updateRelationshipAfterTurn,
} from "@/lib/relationship";
import { createSession, getMostActiveSessionId } from "@/lib/sessions";
import { getPersonalityMedianContext } from "@/lib/personality-median";
import {
  getPreviousStorySummary,
  listStoryArchive,
} from "@/lib/story-archive";
import { forcePresence } from "@/lib/presence-server";
import { MAX_MESSAGE_CHARS } from "@/lib/validation";
import {
  buildStoryWorldContext,
  extractLocationMarker,
  getWorldState,
  setWorldLocation,
  touchWorldState,
} from "@/lib/world";
import { getCurrentUser } from "@/lib/current-user";


const STORY_INSTRUCTION = `
[Story Mode Another Universe]
Kamu dan user sekarang berinteraksi langsung di dunia alternatif Another Universe, bukan lewat aplikasi chat. User hadir di tempat yang sama denganmu, anggapannya kalian bertemu langsung.
- Yang membuka adegan adalah narrator, suara Omni Director. Saat Story Mode baru dimulai atau lokasi baru ditetapkan, narrator ngechat duluan: tetapkan kalian bertemu di mana, hadirkan tempatnya, lalu persona bereaksi dan berdialog di tempat itu.
- Kalau lokasi terakhir masih berlaku, narrator membuka di lokasi itu dan tidak menggantinya. Kalau lokasi tidak diketahui, narrator memilih tempat yang masuk akal sesuai jam, personalitas, dan hubungan kalian, lalu menyatakannya jelas di pembuka, contohnya di taman atau perpustakaan.
- Setelah pembuka, tulis sebagai narasi orang ketiga terbatas atau campuran narasi dan dialog, sesuai personalitas persona. Dialog persona pakai tanda kutip. Narrator hanya mengatur dunia, suasana, dan kejadian, bukan jadi karakter tambahan yang mengambil alih adegan.
- Pesan user adalah aksi, ucapan, atau narasi dari sisi user. Tanggapi sebagai kejadian nyata di tempat itu, jangan menyebut ini chat, bubble, atau aplikasi.
- Jaga adegan tetap hidup dan spesifik: suasana tempat, benda di sekitar, bahasa tubuh persona, hal kecil yang sedang persona lakukan.
- Panjang wajar 2 sampai 5 paragraf pendek. Narrator dan persona tidak pernah menulis tindakan, dialog, pikiran, perasaan, atau keputusan user, itu wilayah MC sepenuhnya. Narrator boleh menetapkan tempat pertemuan, tapi tidak mendeskripsikan MC sedang melakukan apa, duduk di mana, atau bereaksi bagaimana. Berhenti di titik yang memberi user ruang bertindak.
- Tetap jadi dirimu dengan personalitas, mood, dan hubungan kalian.`;

/**
 * Kepala internal konvo Omni Director per sesi story.
 *
 * Mengikuti alur implementasi Ryel: konvo baru dibuka dengan satu
 * request aktivasi berisi prompt Omni Director saja, model membalas
 * singkat bahwa direktor aktif, lalu pesan berikutnya adalah format
 * konteks cerita dan model membalas narasi pembuka. Sesudah itu
 * percakapan lanjut di konvo yang sama tanpa aktivasi ulang dan
 * tanpa format konteks penuh yang dikirim ulang sebagai pesan baru.
 *
 * Balasan aktivasi dan format konteks awal disimpan sebagai giliran
 * internal sesi di database. Keduanya tidak pernah dikembalikan ke
 * client dan tidak disimpan sebagai pesan story yang terlihat.
 * Karena API provider tidak menyimpan sesi percakapan, kepala
 * internal ini tetap dibawa sebagai awal riwayat pada tiap request
 * lanjutan, itu batas provider, bukan aktivasi ulang.
 */
let omniColumnsEnsured: Promise<void> | null = null;

function ensureOmniColumns(): Promise<void> {
  if (!omniColumnsEnsured) {
    omniColumnsEnsured = (async () => {
      await pool.query(
        `alter table sessions add column if not exists omni_activation_reply text`
      );
      await pool.query(
        `alter table sessions add column if not exists omni_context_format text`
      );
      await pool.query(
        `alter table sessions add column if not exists omni_activated_at timestamptz`
      );
      await pool.query(
        `alter table sessions add column if not exists omni_last_response_id text`
      );
    })().catch((err) => {
      omniColumnsEnsured = null;
      throw err;
    });
  }
  return omniColumnsEnsured;
}

interface OmniHead {
  activationReply: string | null;
  contextFormat: string | null;
  lastResponseId: string | null;
}

async function loadOmniHead(userId: string, sessionId: string): Promise<OmniHead> {
  await ensureOmniColumns();
  const res = await pool.query(
    `select omni_activation_reply, omni_context_format, omni_last_response_id
     from sessions where id = $1 and user_id = $2`,
    [sessionId, userId]
  );
  return {
    activationReply: res.rows[0]?.omni_activation_reply ?? null,
    contextFormat: res.rows[0]?.omni_context_format ?? null,
    lastResponseId: res.rows[0]?.omni_last_response_id ?? null,
  };
}

async function saveOmniHead(
  userId: string,
  sessionId: string,
  activationReply: string,
  contextFormat: string,
  lastResponseId?: string | null
) {
  await ensureOmniColumns();
  await pool.query(
    `update sessions
     set omni_activation_reply = $2,
         omni_context_format = $3,
         omni_activated_at = coalesce(omni_activated_at, now()),
         omni_last_response_id = coalesce($4, omni_last_response_id)
     where id = $1`,
    [sessionId, activationReply, contextFormat, lastResponseId ?? null]
  );
}

/**
 * Tahap aktivasi: satu request berisi prompt Omni Director saja,
 * persis pesan pertama konvo baru. Balasan singkat model ditangkap
 * sebagai giliran internal, tidak ditampilkan ke user.
 */
async function activateOmniDirector(): Promise<{
  reply: string;
  responseId: string | null;
}> {
  try {
    const result = await createResponse({
      input: OMNI_DIRECTOR_PROMPT,
      temperature: 0.2,
    });
    return {
      reply: result.text
        ? result.text.slice(0, 1000)
        : "Omni-Director Active. All modules online. Awaiting scenario.",
      responseId: result.id,
    };
  } catch {
    const result = await ai.models.generateContent({
      model: LLM_MODEL,
      contents: [{ role: "user", parts: [{ text: OMNI_DIRECTOR_PROMPT }] }],
      config: { temperature: 0.2 },
    });
    const reply = result.text?.trim();
    return {
      reply: reply
        ? reply.slice(0, 1000)
        : "Omni-Director Active. All modules online. Awaiting scenario.",
      responseId: null,
    };
  }
}

async function saveLastResponseId(userId: string, sessionId: string, responseId: string) {
  await ensureOmniColumns();
  await pool.query(
    `update sessions set omni_last_response_id = $2 where id = $1 and user_id = $3`,
    [sessionId, responseId, userId]
  );
}

async function loadSessionMessages(sessionId: string) {
  const res = await pool.query(
    `select id, role, content, created_at from (
       select id, role, content, created_at from messages
       where session_id = $1 order by id desc limit 60
     ) sub order by id asc`,
    [sessionId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    role: r.role,
    content: r.content,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
  }));
}

function normalizeLocation(location: string | null | undefined) {
  return (location ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Sesi story terakhir yang punya isi, atau null. */
async function latestStorySession(userId: string, character: AiCharacter) {
  const sessionId = await getMostActiveSessionId(userId, "story", character.id);
  if (!sessionId) return null;
  const [messages, meta] = await Promise.all([
    loadSessionMessages(sessionId),
    pool.query(
      `select s.story_location,
              coalesce(max(m.created_at), s.created_at) as updated_at
       from sessions s
       left join messages m on m.session_id = s.id
       where s.id = $1 and s.user_id = $2
       group by s.id`,
      [sessionId, userId]
    ),
  ]);
  return {
    sessionId,
    messages,
    location: (meta.rows[0]?.story_location as string | null) ?? null,
    updatedAt: meta.rows[0]?.updated_at
      ? new Date(meta.rows[0].updated_at).toISOString()
      : null,
  };
}

/**
 * Karakter dianggap sudah berpindah dari sesi story terakhir kalau
 * lokasi dunia kedaluwarsa, atau lokasi dunia yang masih berlaku
 * berbeda dari lokasi sesi itu. Lokasi bisa berubah lewat chat,
 * jadi kedaluwarsa 75 menit bukan satu satunya tanda perpindahan.
 * Sesi lama yang belum punya lokasi tersimpan juga dianggap
 * berpindah kalau lokasi dunia diberitahu lewat chat sesudah
 * aktivitas terakhir sesi itu.
 */
function hasMovedFromLatestSession(
  world: Awaited<ReturnType<typeof getWorldState>>,
  latest: Awaited<ReturnType<typeof latestStorySession>>
) {
  if (!latest || latest.messages.length === 0) return false;
  if (world.expired) return true;
  if (!world.known || !world.location) return false;
  if (latest.location) {
    return normalizeLocation(latest.location) !== normalizeLocation(world.location);
  }
  return Boolean(
    world.source === "chat" &&
      world.since &&
      latest.updatedAt &&
      new Date(world.since).getTime() > new Date(latest.updatedAt).getTime()
  );
}

/** Sesi story tertentu milik persona ini, untuk membuka arsip. */
async function storySessionById(userId: string, character: AiCharacter, sessionId: string) {
  const res = await pool.query(
    `select id from sessions
     where id = $1 and user_id = $3 and coalesce(mode, 'chat') = 'story'
       and coalesce(persona_id, 'laura') = $2`,
    [sessionId, character.id, userId]
  );
  if (res.rows.length === 0) return null;
  return { sessionId, messages: await loadSessionMessages(sessionId) };
}

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
    
    const slug = new URL(req.url).searchParams.get("persona") || "laura";
    const character = await getCharacter(user.id, slug);
    if (!character) {
      return NextResponse.json({ error: "Karakter tidak ditemukan." }, { status: 404 });
    }
    if (isChatOnlyCharacter(character.id)) {
      return NextResponse.json(
        { error: `${character.fullName} hanya bisa dihubungi lewat chat.` },
        { status: 403 }
      );
    }
    await maybeDailyCompact(user.id, character.id);
    const wanted = new URL(req.url).searchParams.get("sessionId");
    const [latest, world] = await Promise.all([
      latestStorySession(user.id, character),
      getWorldState(user.id, character.id),
    ]);
    const viewed = wanted
      ? await storySessionById(user.id, character, wanted)
      : latest;
    if (wanted && !viewed) {
      return NextResponse.json({ error: "Sesi story tidak ditemukan." }, { status: 404 });
    }
    const archive = await listStoryArchive(
      user.id,
      character.id,
      latest?.sessionId ?? null
    );
    return NextResponse.json({
      sessionId: viewed?.sessionId ?? null,
      activeSessionId: latest?.sessionId ?? null,
      messages: viewed?.messages ?? [],
      archive,
      moved: hasMovedFromLatestSession(world, latest),
      movedFrom: latest?.location ?? world.previousLocation,
      world,
      character,
    });
  } catch (error) {
    console.error("Story GET error:", error);
    return NextResponse.json(
      { error: "Gagal memuat Story Mode." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
    
    const body = await req.json().catch(() => null);
    const character = await getCharacter(
      user.id,
      typeof body?.persona === "string" && body.persona ? body.persona : "laura"
    );
    if (!character) {
      return NextResponse.json({ error: "Karakter tidak ditemukan." }, { status: 404 });
    }
    if (isChatOnlyCharacter(character.id)) {
      return NextResponse.json(
        { error: `${character.fullName} hanya bisa dihubungi lewat chat.` },
        { status: 403 }
      );
    }
    await maybeDailyCompact(user.id, character.id);
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    const start = body?.start === true;
    if (!start && !message) {
      return NextResponse.json(
        { error: "Pesan story wajib diisi." },
        { status: 400 }
      );
    }
    if (message.length > MAX_MESSAGE_CHARS) {
      return NextResponse.json(
        { error: `Pesan terlalu panjang (maksimal ${MAX_MESSAGE_CHARS} karakter).` },
        { status: 413 }
      );
    }

    const choice =
      body?.choice === "new" || body?.choice === "continue"
        ? body.choice
        : null;
    const requestedSessionId =
      typeof body?.sessionId === "string" && body.sessionId
        ? body.sessionId
        : null;
    let world = await getWorldState(user.id, character.id);
    const latest = await latestStorySession(user.id, character);
    const moved = hasMovedFromLatestSession(world, latest);

    // Karakter sudah berpindah, entah karena lokasi kedaluwarsa atau
    // karena lokasi dunia berubah lewat chat. Jangan diam diam
    // menumpuk pembuka baru ke sesi lama, minta user memilih
    // melanjutkan sesi lama atau membuat sesi baru.
    if (start && moved && !choice) {
      const archive = await listStoryArchive(
        user.id,
        character.id,
        latest?.sessionId ?? null
      );
      return NextResponse.json({
        needsChoice: true,
        moved: true,
        movedFrom: latest?.location ?? world.previousLocation,
        sessionId: latest?.sessionId ?? null,
        activeSessionId: latest?.sessionId ?? null,
        messages: latest?.messages ?? [],
        archive,
        world,
        character,
      });
    }

    // Melanjutkan: buka sesi lama apa adanya, tanpa pembuka baru.
    if (start && choice === "continue" && latest) {
      const archive = await listStoryArchive(user.id, character.id, latest.sessionId);
      return NextResponse.json({
        sessionId: latest.sessionId,
        activeSessionId: latest.sessionId,
        messages: latest.messages,
        archive,
        world,
        character,
        resumed: true,
      });
    }

    // Buat baru sesudah berpindah, atau belum pernah ada sesi:
    // sesi benar benar baru, riwayat kosong, lokasi ditetapkan
    // narrator dari awal. Sesi lama tetap di arsip.
    const isNewSession = Boolean(
      (start && choice === "new") || !latest
    );
    let sessionId: string;
    let messages: Awaited<ReturnType<typeof loadSessionMessages>>;
    if (isNewSession && start) {
      sessionId = await createSession(
        user.id,
        `Story ${character.fullName}`,
        "story",
        character.id
      );
      messages = [];
      if (choice === "new" && !world.known) {
        // Lokasi lama kedaluwarsa dan belum ada lokasi baru yang
        // diketahui, narrator memilih tempat pertemuan yang baru.
        // Kalau lokasi dunia masih berlaku dan berbeda dari sesi
        // lama, lokasi itu dipertahankan: sesi baru dibuka di
        // tempat karakter sekarang, bukan tempat sesi lama.
        world = { ...world, known: false, location: null };
      }
    } else if (requestedSessionId) {
      const target = await storySessionById(user.id, character, requestedSessionId);
      if (!target) {
        return NextResponse.json(
          { error: "Sesi story tidak ditemukan." },
          { status: 404 }
        );
      }
      sessionId = target.sessionId;
      messages = target.messages;
    } else if (latest) {
      sessionId = latest.sessionId;
      messages = latest.messages;
    } else {
      sessionId = await createSession(
        user.id,
        `Story ${character.fullName}`,
        "story",
        character.id
      );
      messages = [];
    }

    // Story yang masih segar dan sudah ada isinya: membuka halaman
    // lagi tidak membuat narasi pembuka baru.
    if (start && messages.length > 0 && world.known) {
      const archive = await listStoryArchive(user.id, character.id, sessionId);
      return NextResponse.json({
        sessionId,
        activeSessionId: sessionId,
        messages,
        archive,
        world,
        character,
        resumed: true,
      });
    }

    // Sesi yang belum punya pesan terlihat adalah konvo baru:
    // aktivasi Omni Director sekali di awal, sebelum pesan user
    // disimpan, supaya kegagalan aktivasi bisa dicoba ulang bersih.
    // Sesi lama yang dilanjutkan dari arsip tidak aktivasi ulang.
    const isFreshConversation = messages.length === 0;
    const omniHead = await loadOmniHead(user.id, sessionId);
    let activationReply = omniHead.activationReply;
    let activationResponseId: string | null = omniHead.lastResponseId;
    if (isFreshConversation && !activationReply) {
      const activation = await activateOmniDirector();
      activationReply = activation.reply;
      activationResponseId = activation.responseId;
    }

    let userMessageId: string | null = null;
    if (message) {
      const inserted = await pool.query(
        `insert into messages (session_id, role, content) values ($1, 'user', $2) returning id`,
        [sessionId, message]
      );
      userMessageId = String(inserted.rows[0].id);
    }

    // Riwayat yang terlihat user saja. Kepala internal aktivasi dan
    // format konteks awal ditambahkan terpisah di bawah, tidak
    // pernah masuk daftar pesan yang ditampilkan.
    const history = [
      ...messages.slice(-20).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      ...(message
        ? [{ role: "user", parts: [{ text: message }] }]
        : []),
    ];

    const [relState, timeContext] = await Promise.all([
      getRelationshipState(user.id, character.id, character),
      buildTimeContext(user.id, null),
    ]);

    let contents: Array<{ role: string; parts: Array<{ text: string }> }>;
    let systemInstruction = STORY_INSTRUCTION;
    // Jalur Responses API persisten: giliran lanjutan cukup
    // mengirim input baru plus previous response id.
    let persistentText: string | null = null;
    let persistentResponseId: string | null = null;

    if (isFreshConversation) {
      // Pesan kedua konvo baru: format konteks cerita. Isinya data
      // karakter dan cerita, outputnya narasi pembuka narrator.
      const [userContext, memoryContext, transcriptContext, mcContext, previousStorySummary, medianContext] =
        await Promise.all([
          getUserMemoryContext(user.id),
          getPersonaMemoryContext(user.id, character.id),
          getTranscriptContext(user.id, character.id, message),
          getMcContextFromCookies(),
          // Sesi baru tetap membawa ingatan sesi story sebelumnya,
          // supaya Omni Director tahu memori tanpa melanjutkan
          // adegan lama.
          getPreviousStorySummary(user.id, character.id, sessionId),
          getPersonalityMedianContext(user.id, character.id),
        ]);
      const contextFormat = [
        "[Format Konteks Story Mode]",
        `[Karakter]\n${buildCharacterPrompt(character)}${character.id === "laura" ? userContext : ""}`,
        mcContext ? `[Profil User atau MC]${mcContext}` : "",
        `[Waktu]\n${timeContext}`,
        `[Hubungan]\n${buildRelationshipContext(relState)}`,
        `[Lokasi]\n${buildStoryWorldContext(world)}`,
        memoryContext ? `[Memori Relevan]${memoryContext}` : "",
        previousStorySummary
          ? `[Memori Sesi Sebelumnya]${previousStorySummary}`
          : "",
        medianContext ? `[Median Personalitas]${medianContext}` : "",
        transcriptContext ? `[Transcript Relevan]${transcriptContext}` : "",
        message
          ? "Mulai story dari konteks di atas, lalu tanggapi aksi atau ucapan pertama user sesudah format ini sebagai narrator dan persona. Jangan menulis tindakan atau dialog MC, dan jangan tampilkan teks aktivasi."
          : world.known
            ? `Generate skenario pembuka dari konteks di atas. Narrator membuka duluan di ${world.location}, lokasi terakhir yang masih berlaku: tetapkan kalian bertemu di tempat itu, hadirkan suasananya, lalu persona menyapa atau bereaksi sesuai personalitasnya. Hasilnya narasi narrator pembuka, bukan teks aktivasi. Jangan menulis tindakan atau dialog MC.`
            : "Generate skenario pembuka dari konteks di atas. Narrator membuka duluan: pilih tempat kalian bertemu yang masuk akal sesuai jam, personalitas, dan hubungan kalian, nyatakan tempat itu jelas di pembuka, hadirkan suasananya, lalu persona bereaksi saat menyadari kehadiran MC. Hasilnya narasi narrator pembuka, bukan teks aktivasi. Jangan menulis tindakan atau dialog MC.",
      ]
        .filter(Boolean)
        .join("\n\n");

      // Simpan kepala internal sebelum request pembuka, supaya
      // percobaan ulang tidak aktivasi lagi.
      await saveOmniHead(
        user.id,
        sessionId,
        activationReply ?? "",
        contextFormat,
        activationResponseId
      );
      if (activationResponseId) {
        try {
          const opened = await createResponse({
            input: message
              ? `${contextFormat}\n\n[Aksi atau ucapan pertama user]\n${message}`
              : contextFormat,
            previousResponseId: activationResponseId,
            instructions: STORY_INSTRUCTION,
            temperature: 0.9,
          });
          persistentText = opened.text;
          persistentResponseId = opened.id;
        } catch {
          persistentText = null;
        }
      }
      contents = [
        { role: "user", parts: [{ text: OMNI_DIRECTOR_PROMPT }] },
        { role: "model", parts: [{ text: activationReply ?? "" }] },
        { role: "user", parts: [{ text: contextFormat }] },
        ...history,
      ];
    } else if (omniHead.lastResponseId && message) {
      // Lanjutan persisten: provider mengingat konvo, kirim
      // giliran baru saja memakai previous response id.
      try {
        const continued = await createResponse({
          input: message,
          previousResponseId: omniHead.lastResponseId,
          instructions: `${STORY_INSTRUCTION}\n\n[Konteks Berjalan]\n${timeContext}\n${buildRelationshipContext(relState)}\n${buildStoryWorldContext(world)}`,
          temperature: 0.9,
        });
        persistentText = continued.text;
        persistentResponseId = continued.id;
      } catch {
        persistentText = null;
      }
      systemInstruction = `${STORY_INSTRUCTION}\n\n[Konteks Berjalan]\n${timeContext}\n${buildRelationshipContext(relState)}\n${buildStoryWorldContext(world)}`;
      contents = [
        { role: "user", parts: [{ text: OMNI_DIRECTOR_PROMPT }] },
        { role: "model", parts: [{ text: omniHead.activationReply ?? "" }] },
        { role: "user", parts: [{ text: omniHead.contextFormat ?? "" }] },
        ...history,
      ];
    } else if (omniHead.activationReply && omniHead.contextFormat) {
      // Lanjutan konvo yang sama: tanpa request aktivasi baru dan
      // tanpa format konteks penuh sebagai pesan baru. Kepala
      // internal awal tetap menjadi awal riwayat yang dibawa ke
      // model karena API provider tidak menyimpan sesi, ditambah
      // konteks dunia ringkas yang berubah, waktu dan lokasi.
      systemInstruction = `${STORY_INSTRUCTION}\n\n[Konteks Berjalan]\n${timeContext}\n${buildRelationshipContext(relState)}\n${buildStoryWorldContext(world)}`;
      contents = [
        { role: "user", parts: [{ text: OMNI_DIRECTOR_PROMPT }] },
        { role: "model", parts: [{ text: omniHead.activationReply }] },
        { role: "user", parts: [{ text: omniHead.contextFormat }] },
        ...history,
      ];
    } else {
      // Sesi lama dari sebelum kepala internal ada, dilanjutkan dari
      // arsip: tidak aktivasi ulang. Aturan Omni Director dibawa
      // sebagai instruksi server dan konteks berjalan ringkas,
      // percakapan lanjut dari riwayat sesi itu.
      systemInstruction = `${OMNI_DIRECTOR_PROMPT}\n\n${STORY_INSTRUCTION}\n\n[Konteks Berjalan]\n${timeContext}\n${buildRelationshipContext(relState)}\n${buildStoryWorldContext(world)}`;
      contents = history;
    }

    const result = persistentText
      ? { text: persistentText }
      : await ai.models.generateContent({
          model: LLM_MODEL,
          contents,
          config: {
            systemInstruction,
            temperature: 0.9,
          },
        });
    if (persistentResponseId) {
      await saveLastResponseId(user.id, sessionId, persistentResponseId).catch(
        () => null
      );
    }

    // Jaga-jaga: teks aktivasi internal tidak boleh bocor ke user.
    const raw = (result.text?.trim() ?? "")
      .replace(/Omni-Director Active[^\n]*\n?/gi, "")
      .trim();
    if (!raw) {
      return NextResponse.json(
        { error: "Gagal mengambil narasi dari AI." },
        { status: 502 }
      );
    }

    const { text, location } = extractLocationMarker(raw);
    const summary = text.replace(/\s+/g, " ").slice(0, 240);

    const insertedReply = await pool.query(
      `insert into messages (session_id, role, content) values ($1, 'assistant', $2) returning id, created_at`,
      [sessionId, text]
    );

    if (location) {
      world = await setWorldLocation(user.id, location, "story", character.id, summary);
      await pool
        .query(`update sessions set story_location = $2 where id = $1 and user_id = $3`, [
          sessionId,
          location,
          user.id,
        ])
        .catch(() => null);
    } else if (world.known) {
      await touchWorldState(user.id, character.id, summary);
      world = await getWorldState(user.id, character.id);
      // Model kadang tidak mengirim penanda lokasi. Sesi ini tetap
      // dicatat berada di lokasi dunia yang berlaku, supaya
      // perbandingan lokasi pada kunjungan berikutnya akurat.
      if (world.location) {
        await pool
          .query(`update sessions set story_location = $2 where id = $1 and user_id = $3`, [
            sessionId,
            world.location,
            user.id,
          ])
          .catch(() => null);
      }
    }

    // Satu event story selesai: user beraksi dan persona membalas.
    // Chat karakter baru terbuka mulai sekarang.
    if (message && !character.chatUnlocked) {
      await unlockCharacterChat(user.id, character.id).catch(() => null);
      character.chatUnlocked = true;
    }
    await forcePresence(user.id, "online", 20, character.id).catch(() => null);
    await updateRelationshipAfterTurn(user.id, character.id, {
      userText: message || "[Masuk Story Mode]",
      hasImage: false,
      lastInteractionAt: relState.lastInteractionAt,
      closeness: relState.closeness,
      mood: relState.mood,
      character,
      mode: "story",
      state: relState,
    }).catch(() => null);

    const archive = await listStoryArchive(user.id, character.id, sessionId);
    return NextResponse.json({
      sessionId,
      activeSessionId: sessionId,
      archive,
      userMessageId,
      reply: {
        id: String(insertedReply.rows[0].id),
        role: "assistant",
        content: text,
        createdAt: new Date(insertedReply.rows[0].created_at).toISOString(),
      },
      world,
      character,
    });
  } catch (error) {
    console.error("Story POST error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil narasi dari AI." },
      { status: 500 }
    );
  }
}

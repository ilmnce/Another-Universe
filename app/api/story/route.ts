import { NextResponse } from "next/server";
import { ai, LLM_MODEL } from "@/lib/ai";
import { pool } from "@/lib/db";
import { buildCharacterPrompt, getCharacter, unlockCharacterChat, type AiCharacter } from "@/lib/characters";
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
import { forcePresence } from "@/lib/presence-server";
import { MAX_MESSAGE_CHARS } from "@/lib/validation";
import {
  buildStoryWorldContext,
  extractLocationMarker,
  getWorldState,
  setWorldLocation,
  touchWorldState,
} from "@/lib/world";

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

async function loadStorySession(character: AiCharacter) {
  let sessionId = await getMostActiveSessionId("story", character.id);
  if (!sessionId) {
    sessionId = await createSession(
      `Story ${character.fullName}`,
      "story",
      character.id
    );
  }
  const res = await pool.query(
    `select id, role, content, created_at from (
       select id, role, content, created_at from messages
       where session_id = $1 order by id desc limit 60
     ) sub order by id asc`,
    [sessionId]
  );
  return {
    sessionId,
    messages: res.rows.map((r) => ({
      id: String(r.id),
      role: r.role,
      content: r.content,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
    })),
  };
}

export async function GET(req: Request) {
  try {
    const slug = new URL(req.url).searchParams.get("persona") || "laura";
    const character = await getCharacter(slug);
    if (!character) {
      return NextResponse.json({ error: "Karakter tidak ditemukan." }, { status: 404 });
    }
    await maybeDailyCompact(character.id);
    const [{ sessionId, messages }, world] = await Promise.all([
      loadStorySession(character),
      getWorldState(character.id),
    ]);
    return NextResponse.json({ sessionId, messages, world, character });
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
    const body = await req.json().catch(() => null);
    const character = await getCharacter(
      typeof body?.persona === "string" && body.persona ? body.persona : "laura"
    );
    if (!character) {
      return NextResponse.json({ error: "Karakter tidak ditemukan." }, { status: 404 });
    }
    await maybeDailyCompact(character.id);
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

    const { sessionId, messages } = await loadStorySession(character);
    let world = await getWorldState(character.id);

    // Story yang masih segar dan sudah ada isinya: membuka halaman
    // lagi tidak membuat narasi pembuka baru.
    if (start && messages.length > 0 && world.known) {
      return NextResponse.json({ sessionId, messages, world, character, resumed: true });
    }

    let userMessageId: string | null = null;
    if (message) {
      const inserted = await pool.query(
        `insert into messages (session_id, role, content) values ($1, 'user', $2) returning id`,
        [sessionId, message]
      );
      userMessageId = String(inserted.rows[0].id);
    }

    const history = [
      ...messages.slice(-20).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      ...(message
        ? [{ role: "user", parts: [{ text: message }] }]
        : [
            {
              role: "user",
              parts: [
                {
                  text: world.known
                    ? `[Story Mode dimulai. Narrator membuka duluan di ${world.location}, lokasi terakhir yang masih berlaku. Tetapkan bahwa kalian bertemu di tempat itu, hadirkan suasananya, lalu persona menyapa atau bereaksi sesuai personalitasnya. Jangan menulis tindakan atau dialog MC.]`
                    : "[Story Mode dimulai. Narrator membuka duluan: pilih tempat kalian bertemu yang masuk akal sesuai jam, personalitas, dan hubungan kalian, nyatakan tempat itu jelas di pembuka, hadirkan suasananya, lalu persona bereaksi saat menyadari kehadiran MC. Jangan menulis tindakan atau dialog MC.]",
                },
              ],
            },
          ]),
    ];

    const [relState, userContext, timeContext, memoryContext, transcriptContext, mcContext] =
      await Promise.all([
        getRelationshipState(),
        getUserMemoryContext(),
        buildTimeContext(null),
        getPersonaMemoryContext(character.id),
        getTranscriptContext(character.id, message),
        getMcContextFromCookies(),
      ]);

    // Alur dua tahap dalam satu panggilan model:
    // 1. Aktivasi Omni Director, internal server. Balasan aktivasi
    //    disisipkan sebagai giliran model di konteks saja, tidak
    //    disimpan dan tidak pernah ditampilkan ke user.
    // 2. Prompt format konteks Story Mode, lalu riwayat dan giliran
    //    saat ini. Output tahap inilah narrator yang dilihat user.
    const contextFormat = [
      "[Format Konteks Story Mode]",
      `[Karakter]\n${buildCharacterPrompt(character)}${character.id === "laura" ? userContext : ""}`,
      mcContext ? `[Profil User atau MC]${mcContext}` : "",
      `[Waktu]\n${timeContext}`,
      `[Hubungan]\n${buildRelationshipContext(relState)}`,
      `[Lokasi]\n${buildStoryWorldContext(world)}`,
      memoryContext ? `[Memori Relevan]${memoryContext}` : "",
      transcriptContext ? `[Transcript Relevan]${transcriptContext}` : "",
      start && !message
        ? "Generate skenario pembuka dari konteks di atas. Hasilnya adalah narasi narrator pembuka yang menetapkan kalian bertemu di mana, bukan teks aktivasi."
        : "Lanjutkan story dari konteks dan riwayat di bawah ini sebagai narrator dan persona, bukan teks aktivasi.",
    ]
      .filter(Boolean)
      .join("\n\n");

    const result = await ai.models.generateContent({
      model: LLM_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${OMNI_DIRECTOR_PROMPT}\n\n[AKTIVASI INTERNAL SERVER]\nProtokol di atas sekarang aktif untuk sesi Story Mode ini. Tahap aktivasi ini internal, jangan tampilkan teks aktivasi apa pun ke user. Langsung lanjut ke format konteks berikutnya dan hasilkan narasi dari sana.`,
            },
          ],
        },
        {
          role: "model",
          parts: [{ text: "Omni-Director Active. Awaiting scenario." }],
        },
        { role: "user", parts: [{ text: contextFormat }] },
        ...history,
      ],
      config: {
        systemInstruction: STORY_INSTRUCTION,
        temperature: 0.9,
      },
    });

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
      world = await setWorldLocation(location, "story", character.id, summary);
    } else if (world.known) {
      await touchWorldState(character.id, summary);
      world = await getWorldState(character.id);
    }

    // Satu event story selesai: user beraksi dan persona membalas.
    // Chat karakter baru terbuka mulai sekarang.
    if (message && !character.chatUnlocked) {
      await unlockCharacterChat(character.id).catch(() => null);
      character.chatUnlocked = true;
    }
    await forcePresence("online", 20).catch(() => null);
    await updateRelationshipAfterTurn({
      userText: message || "[Masuk Story Mode]",
      hasImage: false,
      lastInteractionAt: relState.lastInteractionAt,
      closeness: relState.closeness,
      mood: relState.mood,
    }).catch(() => null);

    return NextResponse.json({
      sessionId,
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

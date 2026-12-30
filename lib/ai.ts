/**
 * Satu-satunya tempat client LLM dan nama model didefinisikan.
 *
 * Provider-nya River (https://api.river.ai/v1, OpenAI-compatible).
 * Bentuk panggilannya sengaja dipertahankan seperti SDK Gemini lama
 * (`ai.models.generateContent` / `generateContentStream` dengan
 * `contents` + `config.systemInstruction`) supaya lima pemanggilnya
 * tidak perlu berubah; terjemahan ke format chat-completions terjadi
 * di file ini saja.
 *
 * Env:
 * - RIVER_API_KEY      kunci River (server-only). Di deployment lokal
 *                      Muse, ini token lokal untuk sidecar River,
 *                      bukan kunci aslinya.
 * - RIVER_BASE_URL     opsional, default https://api.river.ai/v1.
 *                      Arahkan ke sidecar lokal bila kunci asli ada
 *                      di Secure Vault Muse.
 * - RIVER_MODEL        opsional, model chat utama.
 * - RIVER_VISION_MODEL opsional, model saat ada foto terlampir.
 */

export const LLM_MODEL =
  process.env.RIVER_MODEL || "deepseek-ai/DeepSeek-V4.1-Flash";

const VISION_MODEL =
  process.env.RIVER_VISION_MODEL ||
  "nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-NVFP4";

const BASE_URL = (
  process.env.RIVER_BASE_URL || "https://api.river.ai/v1"
).replace(/\/$/, "");

type Part =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

type Content = { role: string; parts: Part[] };

type GenerateParams = {
  model?: string;
  contents: string | Content[];
  config?: {
    systemInstruction?: string;
    temperature?: number;
    responseMimeType?: string;
  };
};

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
};

function toMessages(params: GenerateParams): {
  messages: ChatMessage[];
  hasImage: boolean;
} {
  const messages: ChatMessage[] = [];
  if (params.config?.systemInstruction) {
    messages.push({ role: "system", content: params.config.systemInstruction });
  }

  if (typeof params.contents === "string") {
    messages.push({ role: "user", content: params.contents });
    return { messages, hasImage: false };
  }

  let hasImage = false;
  for (const content of params.contents) {
    const role = content.role === "model" ? "assistant" : "user";
    const imageParts = content.parts.filter(
      (p): p is Extract<Part, { inlineData: unknown }> => "inlineData" in p
    );
    const text = content.parts
      .filter((p): p is Extract<Part, { text: string }> => "text" in p)
      .map((p) => p.text)
      .join("\n");

    if (imageParts.length === 0) {
      messages.push({ role, content: text });
      continue;
    }

    hasImage = true;
    messages.push({
      role,
      content: [
        { type: "text", text },
        ...imageParts.map((p) => ({
          type: "image_url" as const,
          image_url: {
            url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}`,
          },
        })),
      ],
    });
  }
  return { messages, hasImage };
}

function buildPayload(params: GenerateParams, stream: boolean) {
  const { messages, hasImage } = toMessages(params);
  return {
    // Foto butuh model vision; model chat utama belum tentu bisa
    // membaca gambar.
    model: hasImage ? VISION_MODEL : params.model || LLM_MODEL,
    messages,
    temperature: params.config?.temperature,
    stream,
  };
}

async function postChatCompletions(
  params: GenerateParams,
  stream: boolean
): Promise<Response> {
  const apiKey = process.env.RIVER_API_KEY;
  if (!apiKey) {
    throw new Error("RIVER_API_KEY belum diisi.");
  }
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(buildPayload(params, stream)),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `River API error ${res.status}: ${body.slice(0, 500)}`
    );
  }
  return res;
}

async function generateContent(
  params: GenerateParams
): Promise<{ text: string | undefined }> {
  const res = await postChatCompletions(params, false);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return { text: data.choices?.[0]?.message?.content };
}

async function generateContentStream(
  params: GenerateParams
): Promise<AsyncIterable<{ text: string | undefined }>> {
  const res = await postChatCompletions(params, true);
  if (!res.body) {
    throw new Error("River API tidak mengembalikan body stream.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  async function* chunks(): AsyncIterable<{ text: string | undefined }> {
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice("data:".length).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const text = parsed.choices?.[0]?.delta?.content;
          if (text) yield { text };
        } catch {
          // Baris SSE tidak lengkap/keep-alive: lewati.
        }
      }
    }
  }

  return chunks();
}

export const ai = {
  models: {
    generateContent,
    generateContentStream,
  },
};

/**
 * Responses API dengan sesi persisten di provider.
 * FreeModel terbukti mendukungnya: request pertama disimpan
 * provider, giliran lanjutan cukup mengirim input baru plus
 * previous_response_id dan model mengingat konvo sebelumnya
 * tanpa riwayat dikirim ulang.
 */
export async function createResponse(params: {
  input: string;
  previousResponseId?: string | null;
  instructions?: string;
  temperature?: number;
}): Promise<{ id: string; text: string }> {
  const apiKey = process.env.RIVER_API_KEY;
  if (!apiKey) throw new Error("RIVER_API_KEY belum diisi.");
  const res = await fetch(`${BASE_URL}/responses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      input: params.input,
      store: true,
      ...(params.previousResponseId
        ? { previous_response_id: params.previousResponseId }
        : {}),
      ...(params.instructions ? { instructions: params.instructions } : {}),
      ...(params.temperature !== undefined
        ? { temperature: params.temperature }
        : {}),
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Responses API error ${res.status}: ${body.slice(0, 500)}`);
  }
  const data = (await res.json()) as {
    id?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  };
  const text = (data.output ?? [])
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text" && c.text)
    .map((c) => c.text as string)
    .join("\n")
    .trim();
  if (!data.id) throw new Error("Responses API tidak mengembalikan id.");
  return { id: data.id, text };
}

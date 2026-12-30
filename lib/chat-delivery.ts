import { pool } from "@/lib/db";
import {
  getTypingPersonality,
  planReplyBubbles,
  totalPlanMs,
  type PlannedBubble,
} from "@/lib/typing-personality";

/**
 * Pengiriman balasan AI sebagai bubble terpisah.
 *
 * Server mengirim event NDJSON: typing lalu bubble, berulang.
 * Tiap bubble disimpan sebagai baris pesan sendiri di database,
 * jadi riwayat, pencarian, dan preview daftar chat tetap jalan
 * tanpa perubahan skema. Riwayat lama satu bubble tetap tampil.
 */

export type ChatDeliveryEvent =
  | { type: "typing"; ms: number }
  | { type: "bubble"; id: string | null; content: string; createdAt: string }
  | { type: "done"; bubbles: number };

const MAX_DELIVERY_MS = 14_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Kecilkan jeda kalau rencana terlalu lama, urutan dan isi bubble
 * tidak berubah. Bubble pertama juga tidak perlu jeda berpikir penuh
 * karena waktu generasi model sudah jadi jeda alami.
 */
export function fitPlanToBudget(plan: PlannedBubble[]): PlannedBubble[] {
  if (!plan.length) return plan;
  const fitted = plan.map((b, idx) => ({
    ...b,
    pauseMs: idx === 0 ? Math.min(b.pauseMs, 500) : b.pauseMs,
    typingMs: idx === 0 ? Math.min(b.typingMs, 1600) : b.typingMs,
  }));
  const total = totalPlanMs(fitted);
  if (total <= MAX_DELIVERY_MS) return fitted;
  const scale = MAX_DELIVERY_MS / total;
  return fitted.map((b) => ({
    ...b,
    pauseMs: Math.max(120, Math.round(b.pauseMs * scale)),
    typingMs: Math.max(350, Math.round(b.typingMs * scale)),
  }));
}

export function deliverReplyStream(options: {
  sessionId: string;
  rawReply: string;
  personaId?: string;
  /** Pesan user terakhir, untuk target jumlah bubble per konteks. */
  userText?: string;
  onDelivered?: (joinedReply: string) => void | Promise<void>;
}): ReadableStream<Uint8Array> {
  const profile = getTypingPersonality(options.personaId ?? "laura");
  const plan = fitPlanToBudget(planReplyBubbles(options.rawReply, profile, Math.random, { userText: options.userText }));
  const encoder = new TextEncoder();
  let cancelled = false;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatDeliveryEvent) => {
        if (!cancelled) {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        }
      };
      try {
        for (const bubble of plan) {
          if (cancelled) break;
          if (bubble.pauseMs > 0) await sleep(bubble.pauseMs);
          if (cancelled) break;
          send({ type: "typing", ms: bubble.typingMs });
          await sleep(bubble.typingMs);
          if (cancelled) break;

          let id: string | null = null;
          let createdAt = new Date().toISOString();
          const inserted = await pool.query(
            "insert into messages (session_id, role, content) values ($1, 'assistant', $2) returning id, created_at",
            [options.sessionId, bubble.content]
          );
          if (inserted.rows[0]) {
            id = String(inserted.rows[0].id);
            createdAt = new Date(inserted.rows[0].created_at).toISOString();
          }
          send({ type: "bubble", id, content: bubble.content, createdAt });
        }
        send({ type: "done", bubbles: plan.length });
        if (!cancelled && plan.length) {
          await options.onDelivered?.(plan.map((b) => b.content).join("\n"));
        }
        controller.close();
      } catch (err) {
        if (!cancelled) controller.error(err);
      }
    },
    cancel() {
      cancelled = true;
    },
  });
}

export const CHAT_DELIVERY_HEADERS = {
  "Content-Type": "application/x-ndjson; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  "X-Chat-Delivery": "bubbles-v1",
} as const;

"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, MapPin, SendHorizonal } from "lucide-react";

interface StoryMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
}

interface World {
  location: string | null;
  known: boolean;
  source: "story" | "chat" | null;
  expiresAt: string | null;
}

export function StoryMode({
  personaSlug = "laura",
  personaName = "Laura",
}: {
  personaSlug?: string;
  personaName?: string;
}) {
  const [messages, setMessages] = useState<StoryMessage[]>([]);
  const [world, setWorld] = useState<World | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        const res = await fetch("/api/story", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ start: true, persona: personaSlug }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error("gagal");
        if (Array.isArray(data.messages)) {
          setMessages(data.messages);
        } else if (data.reply) {
          const load = await fetch(`/api/story?persona=${personaSlug}`, { cache: "no-store" });
          const loaded = await load.json().catch(() => null);
          if (Array.isArray(loaded?.messages)) setMessages(loaded.messages);
          else setMessages([data.reply]);
        }
        if (data.world) setWorld(data.world);
      } catch {
        setError("Story Mode gagal dimuat. Coba muat ulang halaman.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    setError(null);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: text, createdAt: new Date().toISOString() },
    ]);
    setSending(true);
    try {
      const res = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, persona: personaSlug }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.reply) throw new Error("gagal");
      setMessages((prev) => [...prev, data.reply]);
      if (data.world) setWorld(data.world);
    } catch {
      setError("Narasi gagal diambil. Coba kirim lagi.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="relative z-10 mx-auto flex h-dvh w-full max-w-3xl flex-col overflow-hidden text-zinc-100">
      {/* Lapisan gelap tipis khusus story, meredupkan black hole di
          belakang narasi tanpa mengubah desain background-nya. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 bg-black/35" />
      <header className="relative z-30 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-black/55 px-3 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            aria-label="Kembali ke daftar chat"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="relative h-10 w-10 shrink-0 sm:h-11 sm:w-11">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/laura-avatar.jpg"
              alt={personaName}
              className="h-10 w-10 rounded-full object-cover grayscale ring-2 ring-white/35 sm:h-11 sm:w-11"
            />
            <span className="au-pulse-dot absolute right-0 bottom-0 h-3 w-3 rounded-full bg-zinc-50 ring-2 ring-zinc-950" />
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="text-[15px] font-bold tracking-tight text-zinc-50">
              {personaName}
            </h1>
            <p className="flex items-center gap-1 truncate text-[11px] text-zinc-400">
              <MapPin className="h-3 w-3 shrink-0" />
              {world?.known && world.location
                ? `Online · ${world.location}`
                : "Story Mode · lokasi belum diketahui"}
            </p>
          </div>
        </div>
        <nav
          aria-label="Mode Laura"
          className="flex shrink-0 items-center rounded-full border border-white/15 bg-white/[0.04] p-0.5 backdrop-blur-md"
        >
          <Link
            href={`/chat/${personaSlug}`}
            className="rounded-full px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:text-white"
          >
            Chat
          </Link>
          <span className="rounded-full bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-950">
            Story
          </span>
        </nav>
      </header>

      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          <div className="flex items-center gap-3 text-zinc-500">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/20" />
            <span className="au-mono-label flex items-center gap-1.5 text-[10px]">
              <BookOpen className="h-3.5 w-3.5" />
              Story Mode
              {world?.known && world.location ? ` · ${world.location}` : ""}
            </span>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/20" />
          </div>

          {loading ? (
            <p className="au-mono-label animate-pulse py-10 text-center text-[11px] text-zinc-400">
              Memasuki dunia {personaName}
            </p>
          ) : null}

          {messages.map((m, i) =>
            m.role === "assistant" ? (
              <article
                key={m.id ?? i}
                className="au-enter whitespace-pre-wrap text-[15px] leading-7 text-zinc-100"
              >
                {m.content}
              </article>
            ) : (
              <div key={m.id ?? i} className="au-enter flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-[10px] border border-white/15 bg-white/[0.06] px-4 py-3 text-sm leading-6 text-zinc-100 backdrop-blur-md">
                  {m.content}
                </p>
              </div>
            )
          )}

          {sending ? (
            <p className="au-mono-label animate-pulse text-[11px] text-zinc-400">
              {personaName} sedang bereaksi
            </p>
          ) : null}
          {error ? <p className="text-sm text-zinc-300">{error}</p> : null}
          <div ref={bottomRef} />
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="relative z-20 shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="au-glass mx-auto flex w-full max-w-2xl items-end gap-2 px-2 py-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={1}
            placeholder="Lakukan atau katakan sesuatu di tempat ini..."
            className="max-h-32 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-base text-zinc-50 placeholder:text-zinc-500 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Kirim aksi story"
            className="au-btn-3d flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
          >
            <SendHorizonal className="h-4.5 w-4.5" />
          </button>
        </div>
      </form>
    </main>
  );
}

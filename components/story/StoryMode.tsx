"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, ChevronDown, ChevronRight, FolderOpen, MapPin, SendHorizonal, X } from "lucide-react";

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
  previousLocation?: string | null;
  expired?: boolean;
}

interface ArchiveSession {
  id: string;
  location: string | null;
  createdAt: string;
  preview: string | null;
  messageCount: number;
  isActive: boolean;
}

interface ArchiveDay {
  dateKey: string;
  label: string;
  sessions: ArchiveSession[];
}

export function StoryMode({
  personaSlug = "laura",
  personaName = "Laura",
  personaAvatarUrl = null,
}: {
  personaSlug?: string;
  personaName?: string;
  personaAvatarUrl?: string | null;
}) {
  const [messages, setMessages] = useState<StoryMessage[]>([]);
  const [world, setWorld] = useState<World | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [archive, setArchive] = useState<ArchiveDay[]>([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const [needsChoice, setNeedsChoice] = useState(false);
  const [movedFrom, setMovedFrom] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const startedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isDesktopInput, setIsDesktopInput] = useState(true);

  // Di mobile enter membuat baris baru dan kirim hanya lewat tombol
  // kirim. Di desktop enter mengirim, shift+enter baris baru, sama
  // seperti input chat.
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setIsDesktopInput(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (input === "" && textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }, [input]);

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
        if (data.sessionId) setSessionId(data.sessionId);
        if (Array.isArray(data.archive)) setArchive(data.archive);
        if (data.needsChoice) setNeedsChoice(true);
        if (typeof data.movedFrom === "string") setMovedFrom(data.movedFrom);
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
        body: JSON.stringify({ message: text, persona: personaSlug, sessionId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.reply) throw new Error("gagal");
      setMessages((prev) => [...prev, data.reply]);
      if (data.sessionId) setSessionId(data.sessionId);
      if (Array.isArray(data.archive)) setArchive(data.archive);
      if (data.world) setWorld(data.world);
    } catch {
      setError("Narasi gagal diambil. Coba kirim lagi.");
    } finally {
      setSending(false);
    }
  }

  async function handleChoice(choice: "new" | "continue") {
    if (choosing) return;
    setChoosing(true);
    setError(null);
    try {
      const res = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start: true, choice, persona: personaSlug }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error("gagal");
      if (data.sessionId) setSessionId(data.sessionId);
      if (Array.isArray(data.archive)) setArchive(data.archive);
      if (data.world) setWorld(data.world);
      if (Array.isArray(data.messages) && data.messages.length > 0) {
        setMessages(data.messages);
      } else if (data.reply) {
        setMessages([data.reply]);
      }
      setNeedsChoice(false);
    } catch {
      setError("Story Mode gagal dimulai. Coba lagi.");
    } finally {
      setChoosing(false);
    }
  }

  async function openArchiveSession(id: string) {
    setArchiveOpen(false);
    setNeedsChoice(false);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/story?persona=${personaSlug}&sessionId=${id}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error("gagal");
      setSessionId(data.sessionId);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      if (Array.isArray(data.archive)) setArchive(data.archive);
      if (data.world) setWorld(data.world);
    } catch {
      setError("Arsip sesi gagal dibuka.");
    } finally {
      setLoading(false);
    }
  }

  function isDayExpanded(day: ArchiveDay, index: number) {
    return expandedDays[day.dateKey] ?? index === 0;
  }

  function sessionTitle(session: ArchiveSession) {
    const time = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(session.createdAt));
    return session.location
      ? `${session.location}, ${time} WIB`
      : `Lokasi tidak diketahui, ${time} WIB`;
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
            {personaAvatarUrl || personaSlug === "laura" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={personaAvatarUrl || "/laura-avatar.jpg"}
                alt={personaName}
                className="h-10 w-10 rounded-full object-cover grayscale ring-2 ring-white/35 sm:h-11 sm:w-11"
              />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/5 text-sm font-bold text-zinc-100 sm:h-11 sm:w-11">
                {personaName.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="au-pulse-dot absolute right-0 bottom-0 h-3 w-3 rounded-full bg-zinc-50 ring-2 ring-zinc-950" />
          </div>
          <div className="min-w-0 leading-tight">
            <h1
              className={`text-[15px] font-bold tracking-tight text-zinc-50 ${personaSlug.startsWith("lily") || personaSlug.startsWith("lumi") ? "lily-glitch" : ""}`}
              data-text={personaSlug.startsWith("lily") || personaSlug.startsWith("lumi") ? personaName : undefined}
            >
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
        <button
          type="button"
          onClick={() => setArchiveOpen(true)}
          aria-label="Buka arsip sesi story"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-300 transition hover:bg-white/10 hover:text-white"
        >
          <FolderOpen className="h-4.5 w-4.5" />
        </button>
        <nav
          aria-label={`Mode ${personaName}`}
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

      {archiveOpen ? (
        <div className="absolute inset-0 z-40 flex bg-black/70 backdrop-blur-sm">
          <aside
            aria-label="Arsip sesi Story Mode"
            className="au-enter flex h-full w-[min(88vw,22rem)] flex-col border-r border-white/15 bg-zinc-950/95 shadow-[24px_0_48px_rgba(0,0,0,0.5)]"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <div>
                <p className="au-mono-label text-[10px] text-zinc-500">
                  Arsip Story Mode
                </p>
                <h2 className="text-sm font-bold text-zinc-50">
                  Sesi bersama {personaName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                aria-label="Tutup arsip"
                className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {archive.map((day, dayIndex) => (
                <section key={day.dateKey} className="mb-4">
                  <button
                    type="button"
                    aria-expanded={isDayExpanded(day, dayIndex)}
                    onClick={() =>
                      setExpandedDays((prev) => ({
                        ...prev,
                        [day.dateKey]: !isDayExpanded(day, dayIndex),
                      }))
                    }
                    className="au-mono-label flex w-full items-center gap-1.5 rounded-[8px] px-1 py-1 text-left text-[10px] text-zinc-300 transition hover:bg-white/[0.05] hover:text-white"
                  >
                    {isDayExpanded(day, dayIndex) ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                    {day.label}
                    <span className="text-zinc-600">{day.dateKey}</span>
                    <span className="ml-auto text-zinc-600">
                      {day.sessions.length} sesi
                    </span>
                  </button>
                  {!isDayExpanded(day, dayIndex) ? null : day.sessions.length === 0 ? (
                    <p className="mt-1.5 rounded-[10px] border border-dashed border-white/10 px-3 py-2.5 text-xs text-zinc-600">
                      Tidak ada sesi story hari ini.
                    </p>
                  ) : (
                    <div className="mt-1.5 flex flex-col gap-1.5">
                      {day.sessions.map((session) => (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() => openArchiveSession(session.id)}
                          className={`rounded-[10px] border px-3 py-2.5 text-left transition ${
                            session.id === sessionId
                              ? "border-white/60 bg-white/10"
                              : "border-white/10 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.06]"
                          }`}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13px] font-semibold text-zinc-50">
                              {sessionTitle(session)}
                            </span>
                            {session.isActive ? (
                              <span className="shrink-0 rounded-full bg-zinc-50 px-2 py-0.5 text-[10px] font-bold text-zinc-950">
                                Aktif
                              </span>
                            ) : session.id === sessionId ? (
                              <span className="shrink-0 rounded-full border border-white/30 px-2 py-0.5 text-[10px] font-semibold text-zinc-200">
                                Dibuka
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-zinc-500">
                            {session.messageCount} pesan
                          </span>
                          {session.preview ? (
                            <span className="mt-1 line-clamp-2 block text-xs leading-5 text-zinc-400">
                              {session.preview}
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </aside>
          <button
            type="button"
            aria-label="Tutup arsip"
            className="flex-1"
            onClick={() => setArchiveOpen(false)}
          />
        </div>
      ) : null}

      {needsChoice ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Karakter sudah berpindah"
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
        >
          <div className="au-glass au-depth au-enter w-[min(92vw,24rem)] px-6 py-6 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/25 bg-white/5 text-zinc-100">
              <MapPin className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-zinc-50">
              {personaName} sudah berpindah
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              {personaName} sudah berpindah dari sebelumnya
              {movedFrom ?? world?.previousLocation
                ? `, terakhir kalian bertemu di ${movedFrom ?? world?.previousLocation}`
                : ""}
              {world?.known && world.location
                ? `, sekarang dia di ${world.location}`
                : ""}
              . Mau melanjutkan sesi lama, atau buat sesi baru di tempat
              dia sekarang?
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={choosing}
                onClick={() => handleChoice("new")}
                className="au-btn-3d w-full rounded-[10px] bg-zinc-50 px-4 py-3 text-sm font-bold text-zinc-950 disabled:opacity-50"
              >
                {choosing ? "Memasuki dunia..." : "Buat baru"}
              </button>
              <button
                type="button"
                disabled={choosing}
                onClick={() => handleChoice("continue")}
                className="w-full rounded-[10px] border border-white/10 bg-zinc-800/60 px-4 py-3 text-sm font-semibold text-zinc-400 transition hover:text-zinc-200 disabled:opacity-50"
              >
                Lanjutkan sesi lama
              </button>
              <Link
                href="/"
                className="py-1 text-sm font-medium text-zinc-500 transition hover:text-zinc-300"
              >
                Batal
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="relative z-20 shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="au-glass mx-auto flex w-full max-w-2xl items-end gap-2 px-2 py-2">
          <textarea
            ref={textareaRef}
            value={input}
            enterKeyHint="enter"
            onChange={(e) => {
              setInput(e.target.value);
              const el = textareaRef.current;
              if (el) {
                el.style.height = "auto";
                el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
              }
            }}
            onKeyDown={(e) => {
              if (
                isDesktopInput &&
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                if (!sending && input.trim()) {
                  e.currentTarget.form?.requestSubmit();
                }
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

"use client";

import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { formatMoodLabel } from "@/lib/mood";

interface MemoryItem {
  id?: string;
  category?: string;
  content: string;
}

interface InspectorPanelProps {
  personaSlug?: string;
  sessionId?: string | null;
  relationship?: {
    closeness: number | null;
    mood: string;
    moodLabel?: string;
    relationshipLabel?: string;
    moodProfileLabel?: string;
    unknowable?: boolean;
  } | null;
  refreshKey?: number;
  onClose?: () => void;
}

export function InspectorPanel({
  personaSlug = "laura",
  sessionId,
  relationship,
  refreshKey = 0,
  onClose,
}: InspectorPanelProps) {
  const [fetchedState, setFetchedState] = useState<{
    closeness: number | null;
    mood: string;
    moodLabel?: string;
    relationshipLabel?: string;
    moodProfileLabel?: string;
    unknowable?: boolean;
    summary?: string | null;
  } | null>(null);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  // closeness/mood dari prop relationship selalu paling segar (page
  // me-refresh-nya tiap selesai chat); summary hanya ada dari fetch.
  // Digabung saat render, bukan disinkronkan lewat effect.
  const stateData = relationship
    ? { ...relationship, summary: fetchedState?.summary ?? null }
    : fetchedState;

  async function fetchInspector() {
    const stateParams = new URLSearchParams({ persona: personaSlug });
    if (sessionId) stateParams.set("sessionId", sessionId);
    const stateUrl = `/api/state?${stateParams.toString()}`;
    const stateRes = await fetch(stateUrl);
    if (stateRes.ok) {
      const data = await stateRes.json();
      setFetchedState({
        closeness: typeof data?.closeness === "number" ? data.closeness : null,
        mood: typeof data?.mood === "string" ? data.mood : "netral",
        moodLabel: data?.moodLabel,
        relationshipLabel: data?.relationshipLabel,
        moodProfileLabel: data?.moodProfileLabel,
        unknowable: Boolean(data?.unknowable),
        summary: typeof data?.summary === "string" ? data.summary : null,
      });
    }

    const memUrl = sessionId
      ? `/api/memories?sessionId=${encodeURIComponent(sessionId)}`
      : "/api/memories";
    const memRes = await fetch(memUrl);
    if (memRes.ok) {
      const memJson = await memRes.json();
      const list = Array.isArray(memJson)
        ? memJson
        : Array.isArray(memJson?.memories)
          ? memJson.memories
          : [];
      setMemories(list);
    }
  }

  async function loadInspector() {
    setLoading(true);
    try {
      await fetchInspector();
    } catch {
      // Panel tetap tampil dengan data terakhir bila muat ulang gagal.
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (active) await fetchInspector();
      } catch {
        // Panel tetap tampil dengan data terakhir bila muat ulang gagal.
      }
    })();
    return () => {
      active = false;
    };
    // fetchInspector membaca sessionId; refreshKey memicu muat ulang
    // tiap jumlah pesan berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, refreshKey]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-zinc-800 px-4">
        <span className="text-sm font-semibold tracking-tight">
          State {"&"} Memori
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void loadInspector()}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Refresh state dan memori"
            >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          {onClose && (
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        aria-label="Tutup panel"
        >
        <X className="h-4 w-4" />
      </button>
    )}
        </div>
      </div>

      <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
        <section className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
          <h2 className="mb-1.5 font-medium text-zinc-200">
            Mood {"&"} Relationship
          </h2>
          {stateData ? (
      <div className="space-y-1.5 text-zinc-300">
        <p>
          Mood{" "}
          <span className="font-medium text-zinc-100">
{stateData.moodLabel ?? formatMoodLabel(stateData.mood)}
          </span>
        </p>
        <p>
          Relationship{" "}
          <span className="font-medium text-zinc-100">
            {stateData.unknowable
              ? "???"
              : stateData.relationshipLabel ?? "Asing"}
          </span>
          {!stateData.unknowable && stateData.closeness !== null ? (
            <span className="text-zinc-500"> · {stateData.closeness}/100</span>
          ) : null}
        </p>
        {stateData.moodProfileLabel ? (
          <p className="text-zinc-500">{stateData.moodProfileLabel}</p>
        ) : null}
      </div>
    ) : loading ? (
      <div className="h-4 w-28 animate-pulse rounded bg-zinc-800" />
    ) : (
      <p className="text-zinc-400">Memuat status...</p>
    )}
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
          <h2 className="mb-1.5 font-medium text-zinc-200">Ringkasan Sesi</h2>
          <p className="whitespace-pre-wrap leading-relaxed text-zinc-400">
            {stateData?.summary || "Belum ada ringkasan untuk sesi ini."}
          </p>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-medium text-zinc-200">Memori</h2>
            {memories.length > 0 && (
      <span className="text-[10px] text-zinc-500">
        {memories.length} item
      </span>
    )}
          </div>

          {loading && memories.length === 0 ? (
      <div className="space-y-2">
        {[1, 2].map((item) => (
        <div
          key={item}
          className="h-12 animate-pulse rounded-lg bg-zinc-800/60"
          />
      ))}
      </div>
    ) : memories.length === 0 ? (
      <p className="leading-relaxed text-zinc-400">
        Belum ada memori tersimpan. Memori akan muncul di sini setelah
        obrolan menghasilkan fakta atau ringkasan harian.
      </p>
    ) : (
      <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
        {memories.map((m, idx) => (
        <li
          key={m.id ?? idx}
          className="rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-2.5 text-zinc-200"
          >
          {m.category && (
            <span className="mb-1 inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-400">
              {m.category}
            </span>
          )}
          <p className="break-words leading-relaxed">{m.content}</p>
        </li>
      ))}
      </ul>
    )}
        </section>
      </div>
    </div>
  );
}

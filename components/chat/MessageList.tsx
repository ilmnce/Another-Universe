"use client";

import { useRef, useState, type ReactNode, type RefObject } from "react";
import { ArrowDown, Bot } from "lucide-react";
import { renderInlineMarkdown } from "@/lib/formatMessage";
import { formatDayDivider, formatTimeWib } from "@/lib/time";
import type { VisibleItem } from "./types";

type MessageListProps = {
  personaName?: string;
  personaSlug?: string;
  personaAvatarUrl?: string | null;
  items: VisibleItem[];
  totalMessages: number;
  loading: boolean;
  emptyLabel: string;
  editingIndex: number | null;
  editingText: string;
  onEditingTextChange: (text: string) => void;
  onCancelEdit: () => void;
  onSaveEdit: (index: number) => void;
  copiedIndex: number | null;
  openMenuIndex: number | null;
  onToggleMenu: (index: number) => void;
  onCopy: (text: string, index: number) => void;
  onRetry: (index: number) => void;
  onDelete: (index: number) => void;
  onStartEdit: (index: number, content: string) => void;
  bottomRef: RefObject<HTMLDivElement | null>;
  hasMore?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => Promise<void>;
};

/**
 * Daftar bubble chat: pemisah hari, foto, edit inline,
 * retry/hapus untuk balasan gagal, salin, dan menu per pesan.
 * Semua state tinggal di page; komponen ini murni menampilkan.
 */
export function MessageList({
  personaName = "Laura",
  personaSlug = "laura",
  personaAvatarUrl = null,
  items,
  totalMessages,
  loading,
  emptyLabel,
  editingIndex,
  editingText,
  onEditingTextChange,
  onCancelEdit,
  onSaveEdit,
  copiedIndex,
  openMenuIndex,
  onToggleMenu,
  onCopy,
  onRetry,
  onDelete,
  onStartEdit,
  bottomRef,
  hasMore = false,
  loadingOlder = false,
  onLoadOlder,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [showJump, setShowJump] = useState(false);
  const showJumpRef = useRef(false);
  // Cache hasil render markdown per isi pesan, supaya render ulang
  // daftar (polling, mengetik, scroll) tidak memparsing ulang
  // semua bubble lama. Dibatasi supaya tidak tumbuh tanpa akhir.
  const [markdownCache] = useState(() => new Map<string, ReactNode>());
  function renderContent(content: string): ReactNode {
    const cached = markdownCache.get(content);
    if (cached !== undefined) return cached;
    const rendered = renderInlineMarkdown(content);
    if (markdownCache.size > 240) markdownCache.clear();
    markdownCache.set(content, rendered);
    return rendered;
  }

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const next = el.scrollHeight - el.scrollTop - el.clientHeight > 320;
    if (next !== showJumpRef.current) {
      showJumpRef.current = next;
      setShowJump(next);
    }
  }

  function jumpToBottom() {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  async function handleLoadOlder() {
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight ?? 0;
    const prevTop = el?.scrollTop ?? 0;
    await onLoadOlder?.();
    // Jaga posisi baca: geser scroll sebesar tinggi konten yang
    // baru ditambahkan di atas.
    requestAnimationFrame(() => {
      if (el) el.scrollTop = prevTop + (el.scrollHeight - prevHeight);
    });
  }
  return (
    <div ref={scrollRef} onScroll={handleScroll} className="au-chat-scroll relative z-0 min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4">
      <div className="mx-auto w-full max-w-2xl">
        {hasMore && (
          <div className="flex justify-center pb-1">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => void handleLoadOlder()}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 px-3 py-1 text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {loadingOlder ? "Memuat..." : "Muat pesan lebih lama"}
            </button>
          </div>
        )}

        {items.length === 0 && (
          <div className="au-enter mx-auto mt-14 flex max-w-xs flex-col items-center text-center">
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-white/[0.04] backdrop-blur-md">
              <Bot className="h-7 w-7 text-zinc-200" />
              <span className="au-pulse-dot absolute right-1 bottom-1 h-2.5 w-2.5 rounded-full bg-zinc-50 ring-2 ring-zinc-950" />
            </span>
            <p className="au-mono-label au-loading-negative mt-4 text-[10px]">
              Another Universe
            </p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              {emptyLabel}
            </p>
          </div>
        )}

        {items.map(({ msg, originalIndex, showDivider }, itemIndex) => {
          const prevItem = items[itemIndex - 1];
          const nextItem = items[itemIndex + 1];
          const groupedWithPrev =
            !showDivider && prevItem?.msg.role === msg.role;
          const lastInGroup =
            !nextItem || nextItem.showDivider || nextItem.msg.role !== msg.role;
          return (
          <div
            key={msg.id ?? originalIndex}
            className={`au-msg-row ${groupedWithPrev ? "mt-1" : "mt-4 first:mt-0"}`}
          >
            {showDivider && msg.createdAt && (
              <div className="my-4 flex items-center gap-3" aria-hidden>
                <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/20" />
                <span className="au-mono-label rounded-full border border-white/15 bg-black/50 px-3 py-1 text-[9px] text-zinc-400 backdrop-blur-md">
                  {formatDayDivider(msg.createdAt)}
                </span>
                <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/20" />
              </div>
            )}

            <div
              className={`flex items-end gap-2 ${
                msg.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {msg.role === "assistant" &&
                (lastInGroup ? (
                  personaAvatarUrl || personaSlug === "laura" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={personaAvatarUrl || "/laura-avatar.jpg"}
                      alt={personaName}
                      loading="lazy"
                      decoding="async"
                      className="mb-0.5 h-7 w-7 shrink-0 rounded-full object-cover grayscale ring-1 ring-white/30 shadow-[0_0_10px_rgba(255,255,255,0.16)]"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/5 text-[11px] font-bold text-zinc-100"
                    >
                      {personaName.charAt(0).toUpperCase()}
                    </span>
                  )
                ) : (
                  <span className="w-7 shrink-0" aria-hidden />
                ))}
              <div
                className={`group relative au-rise max-w-[85%] break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[75%] ${
                  msg.role === "user"
                    ? `au-bubble-user ${lastInGroup ? "au-bubble-tail-user" : ""}`
                    : `au-bubble-laura text-[var(--text-primary)] ${lastInGroup ? "au-bubble-tail-laura" : ""}`
                }`}
              >
                {msg.imageUrl && (
                  // Signed URL / data URL dinamis dari storage privat;
                  // next/image tidak cocok untuk sumber seperti ini.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={msg.imageUrl}
                    alt="Lampiran"
                    loading="lazy"
                    decoding="async"
                    className="mb-2 max-h-60 rounded-lg object-cover"
                  />
                )}

                {editingIndex === originalIndex ? (
                  <div className="min-w-[220px] space-y-2">
                    <textarea
                      value={editingText}
                      onChange={(e) => onEditingTextChange(e.target.value)}
                      rows={3}
                      enterKeyHint="enter"
                      className="w-full resize-none rounded-lg border border-white/25 bg-black/60 p-2 text-sm text-white focus:outline-none"
                    />
                    <div className="flex justify-end gap-2 text-xs">
                      <button
                        type="button"
                        onClick={onCancelEdit}
                        className="text-zinc-100/80 hover:text-white"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveEdit(originalIndex)}
                        className="rounded bg-white px-2.5 py-1 font-medium text-zinc-900"
                      >
                        Simpan {"&"} Refresh
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {msg.content ? (
                      renderContent(msg.content)
                    ) : loading && originalIndex === totalMessages - 1 ? (
                      <span
                        className="flex items-center gap-1.5 py-1.5"
                        role="status"
                        aria-label={`${personaName} sedang mengetik`}
                      >
                        <span className="au-typing-dot" />
                        <span className="au-typing-dot" />
                        <span className="au-typing-dot" />
                      </span>
                    ) : (
                      ""
                    )}
                  </p>
                )}

                {msg.role === "assistant" && msg.failed && !loading && (
                  <div className="mt-2 flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => onRetry(originalIndex)}
                      className="text-zinc-300 underline hover:text-zinc-200"
                    >
                      Coba lagi
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(originalIndex)}
                      className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Hapus error
                    </button>
                  </div>
                )}

                <div className="mt-1.5 flex items-center justify-end gap-2 text-[11px] opacity-75 transition-opacity group-hover:opacity-100">
                  {msg.createdAt && (
                    <span className="font-mono text-[10px] tracking-wide opacity-70 tabular-nums">
                      {formatTimeWib(msg.createdAt)}
                    </span>
                  )}

                  {msg.role === "assistant" && msg.content && (
                    <button
                      type="button"
                      onClick={() => onCopy(msg.content, originalIndex)}
                      className="rounded px-1 py-0.5 text-[var(--text-secondary)] hover:bg-white/10 hover:text-white"
                    >
                      {copiedIndex === originalIndex ? "Tersalin" : "Salin"}
                    </button>
                  )}

                  {!loading && editingIndex !== originalIndex && (
                    <button
                      type="button"
                      onClick={() => onToggleMenu(originalIndex)}
                      aria-label="Opsi pesan"
                      className="px-1 text-xs leading-none opacity-75 hover:opacity-100"
                    >
                      ⋮
                    </button>
                  )}
                </div>

                {openMenuIndex === originalIndex && (
                  <div
                    className={`absolute z-20 mt-1 w-32 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 text-xs text-[var(--text-primary)] shadow-lg ${
                      msg.role === "user" ? "right-2" : "left-2"
                    }`}
                  >
                    {msg.role === "user" && (
                      <button
                        type="button"
                        onClick={() => onStartEdit(originalIndex, msg.content)}
                        className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-card-hover)]"
                      >
                        Edit pesan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete(originalIndex)}
                      className="w-full px-3 py-1.5 text-left text-red-400 hover:bg-[var(--bg-card-hover)]"
                    >
                      Hapus pesan
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          );
        })}

        <div ref={bottomRef} />
      </div>

      {showJump && (
        <button
          type="button"
          onClick={jumpToBottom}
          aria-label="Lompat ke pesan terbaru"
          title="Pesan terbaru"
          className="au-btn-3d au-enter sticky bottom-3 left-full z-20 flex h-10 w-10 -translate-x-1 items-center justify-center rounded-full"
        >
          <ArrowDown className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

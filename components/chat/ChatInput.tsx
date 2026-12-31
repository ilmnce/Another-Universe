"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { ImagePlus, SendHorizontal, X } from "lucide-react";

type ChatInputProps = {
  personaName?: string;
  input: string;
  onInputChange: (text: string) => void;
  pendingImage: string | null;
  onClearPendingImage: () => void;
  loading: boolean;
  sessionId: string | null;
  onSubmit: (e: FormEvent) => void;
  onImageChange: (e: ChangeEvent<HTMLInputElement>) => void;
};

/**
 * Kotak ketik + tombol foto + preview foto yang siap dikirim.
 * Deteksi desktop/mobile dan resize textarea tinggal di sini;
 * state pesan tetap milik page.
 */
export function ChatInput({
  personaName = "Laura",
  input,
  onInputChange,
  pendingImage,
  onClearPendingImage,
  loading,
  sessionId,
  onSubmit,
  onImageChange,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDesktopInput, setIsDesktopInput] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setIsDesktopInput(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Setelah pesan terkirim input dikosongkan page; kembalikan tinggi
  // textarea ke semula.
  useEffect(() => {
    if (input === "" && textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }, [input]);

  function resizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }

  return (
    <>
      {pendingImage && (
        <div className="shrink-0 px-3 pt-2">
          <div className="au-glass mx-auto flex w-full max-w-2xl items-center gap-3 px-3 py-2.5">
            {/* Data URL hasil kompresi client; bukan aset statis. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pendingImage}
              alt="Preview"
              className="h-14 w-14 rounded-lg border border-[var(--border-subtle)] object-cover"
            />
            <span className="flex-1 text-xs text-[var(--text-secondary)]">
              Foto siap dikirim
            </span>
            <button
              type="button"
              onClick={onClearPendingImage}
              aria-label="Hapus foto"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={onSubmit}
        className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="au-glass au-depth mx-auto flex w-full max-w-2xl items-end gap-2 p-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={onImageChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={loading || !sessionId}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Lampirkan foto"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-200 transition hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/10 hover:text-white disabled:opacity-40 disabled:hover:translate-y-0"
            title="Lampirkan foto"
          >
            <ImagePlus className="h-5 w-5" />
          </button>
          <textarea
            ref={textareaRef}
            rows={1}
            enterKeyHint="enter"
            value={input}
            onChange={(e) => {
              onInputChange(e.target.value);
              resizeTextarea();
            }}
            onKeyDown={(e) => {
              if (
                isDesktopInput &&
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                if (!loading && sessionId && (input.trim() || pendingImage)) {
                  e.currentTarget.form?.requestSubmit();
                }
              }
            }}
            placeholder={`Tulis pesan ke ${personaName}...`}
            className="max-h-32 min-h-10 flex-1 resize-none overflow-y-auto rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm leading-relaxed text-zinc-50 placeholder:text-zinc-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition focus:border-white/40 focus:outline-none focus:ring-2 focus:ring-white/15"
          />
          <button
            type="submit"
            disabled={loading || !sessionId || (!input.trim() && !pendingImage)}
            aria-label="Kirim pesan"
            className="au-btn-3d flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold disabled:opacity-40 disabled:hover:transform-none"
          >
            <span className="hidden sm:inline">Kirim</span>
            <SendHorizontal className="h-4.5 w-4.5" />
          </button>
        </div>
      </form>
    </>
  );
}

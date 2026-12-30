import type { ReactNode } from "react";
import { Bot, Plus } from "lucide-react";
import Link from "next/link";
import type { AiFriend } from "@/lib/ai-friends";

export function ScreenShell({
  eyebrow,
  title,
  subtitle,
  action,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pt-6 pb-32 sm:px-6 sm:pt-10">
      <header className="au-enter flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="au-mono-label text-[10px] text-zinc-500">{eyebrow}</p>
          <h1 className="mt-1.5 truncate text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1.5 text-sm text-zinc-400">{subtitle}</p>
          ) : null}
        </div>
        {action}
      </header>
      <div className="mt-6 flex flex-col gap-3">{children}</div>
    </main>
  );
}

export function FriendAvatar({
  friend,
  size = "md",
}: {
  friend: Pick<AiFriend, "name" | "avatarUrl" | "status">;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "h-16 w-16" : "h-12 w-12";
  return (
    <div className={`relative ${box} shrink-0`}>
      {friend.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={friend.avatarUrl}
          alt={friend.name}
          className={`${box} rounded-full object-cover grayscale ring-1 ring-white/30 shadow-[0_0_18px_rgba(255,255,255,0.14)]`}
        />
      ) : (
        <div
          className={`${box} flex items-center justify-center rounded-full border border-dashed border-white/30 bg-white/5 text-zinc-300`}
          aria-hidden
        >
          <Bot className={size === "lg" ? "h-7 w-7" : "h-5 w-5"} />
        </div>
      )}
      <span
        className={`absolute right-0 bottom-0 h-3 w-3 rounded-full ring-2 ring-zinc-950 ${
          friend.status === "online"
            ? "au-pulse-dot bg-zinc-50"
            : "bg-zinc-600"
        }`}
        aria-label={friend.status === "online" ? "Online" : "Belum terhubung"}
      />
    </div>
  );
}

export function EmptyFriendSlot() {
  return (
    <Link
      href="/add"
      className="au-enter au-enter-2 group flex items-center gap-3.5 rounded-[10px] border border-dashed border-white/20 bg-white/[0.02] px-4 py-4 backdrop-blur-md transition hover:border-white/40 hover:bg-white/[0.05]"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-dashed border-white/25 text-zinc-400 transition group-hover:text-zinc-100">
        <Plus className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-zinc-200">
          Belum ada teman AI lain
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500">
          Slot kosong. Cara menambah AI menyusul, kerangkanya sudah siap.
        </span>
      </span>
    </Link>
  );
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });
  }
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  });
}

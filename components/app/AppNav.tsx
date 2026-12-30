"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Plus, UserRound, UsersRound } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Chats", icon: MessageCircle },
  { href: "/friends", label: "Teman AI", icon: UsersRound },
  { href: "/add", label: "Tambah", icon: Plus },
  { href: "/profile", label: "Profile", icon: UserRound },
] as const;

export function AppNav() {
  const pathname = usePathname();
  // Layar chat dan story punya header dan input sendiri, nav bawah
  // disembunyikan supaya input tidak tertutup navigasi.
  if (pathname.startsWith("/chat") || pathname.startsWith("/story")) return null;
  if (pathname === "/login" || pathname === "/signup") return null;

  return (
    <nav
      aria-label="Navigasi utama"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="au-glass pointer-events-auto grid w-full max-w-md grid-cols-4 gap-1 p-1.5">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-2 text-[11px] font-medium transition ${
                active
                  ? "bg-zinc-100 text-zinc-950 shadow-[0_8px_24px_rgba(255,255,255,0.18)]"
                  : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

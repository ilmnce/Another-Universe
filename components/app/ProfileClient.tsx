"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Bot,
  Check,
  ChevronRight,
  MessageCircle,
  LogOut,
  Moon,
  Pencil,
  Settings,
  Sparkles,
} from "lucide-react";
import { loadDraftFriends } from "@/lib/ai-friends";
import { ScreenShell } from "@/components/app/ui";

const inputClass =
  "w-full rounded-[10px] border border-white/12 bg-black/40 px-3.5 py-3 text-sm text-zinc-50 placeholder:text-zinc-600 transition focus:border-white/45 focus:outline-none focus:ring-2 focus:ring-white/15";
const labelClass = "au-mono-label mb-2 block text-[10px] text-zinc-400";

const SETTINGS = [
  { icon: Bell, label: "Notifikasi", note: "Placeholder" },
  { icon: Moon, label: "Tampilan", note: "Monochrome" },
  { icon: Sparkles, label: "Background", note: "Black hole glitch" },
  { icon: Settings, label: "Pengaturan lain", note: "Menyusul" },
] as const;

export function ProfileClient({
  sessionCount,
  messageCount,
  memoryCount,
  authUsername,
}: {
  sessionCount: number;
  messageCount: number;
  memoryCount: number;
  authUsername: string | null;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState({
    firstName: "",
    lastName: "",
    physicalDescription: "",
    personality: "",
    otherDescription: "",
    status: "Di Another Universe",
    bio: "",
  });
  const [draftCount, setDraftCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraftCount(loadDraftFriends().length);
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.profile) setProfile((prev) => ({ ...prev, ...d.profile }));
      })
      .catch(() => undefined);
  }, []);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    if (data?.profile) setProfile((prev) => ({ ...prev, ...data.profile }));
    setEditing(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  }
  const displayName =
    `${profile.firstName} ${profile.lastName}`.trim() || authUsername || "Ryel";

  const stats = [
    { icon: Bot, label: "Teman AI", value: 1 + draftCount },
    { icon: MessageCircle, label: "Sesi chat", value: sessionCount },
    { icon: Sparkles, label: "Pesan", value: messageCount },
  ];

  return (
    <ScreenShell eyebrow="Another Universe" title="Profile">
      <section className="au-glass au-enter au-enter-1 px-5 py-6">
        <div className="flex flex-col items-center text-center">
          <div className="au-float relative">
            <div className="flex h-24 w-24 items-center justify-center rounded-full border border-white/25 bg-gradient-to-br from-zinc-100 via-zinc-400 to-zinc-800 text-4xl font-bold text-zinc-950 shadow-[0_0_44px_rgba(255,255,255,0.22)]">
              {displayName.trim().charAt(0).toUpperCase() || "R"}
            </div>
            <span className="au-pulse-dot absolute right-1 bottom-1 h-4 w-4 rounded-full bg-zinc-50 ring-4 ring-zinc-950" />
          </div>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-zinc-50">
            {displayName}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500">{authUsername ? `@${authUsername}` : ""}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-300">
            {profile.status}
          </p>
          {profile.bio ? (
            <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-500">
              {profile.bio}
            </p>
          ) : null}
          {profile.physicalDescription ? (
            <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-zinc-400">
              {profile.physicalDescription}
            </p>
          ) : null}
          {profile.personality ? (
            <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-400">
              {profile.personality}
            </p>
          ) : null}
          {profile.otherDescription ? (
            <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-400">
              {profile.otherDescription}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => setEditing((value) => !value)}
            className="au-btn-3d mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold"
          >
            {saved ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            {saved ? "Tersimpan" : editing ? "Tutup Editor" : "Edit Profile"}
          </button>
          <p className="au-mono-label mt-3 text-[9px] text-zinc-600">
            {memoryCount} memori tersimpan bersama teman AI kamu
          </p>
        </div>

        {editing ? (
          <form
            onSubmit={handleSave}
            className="mt-6 flex flex-col gap-4 border-t border-white/10 pt-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-first-name" className={labelClass}>
                  Nama depan
                </label>
                <input
                  id="profile-first-name"
                  value={profile.firstName}
                  onChange={(event) =>
                    setProfile({ ...profile, firstName: event.target.value })
                  }
                  placeholder="Nama depan MC"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="profile-last-name" className={labelClass}>
                  Nama belakang
                </label>
                <input
                  id="profile-last-name"
                  value={profile.lastName}
                  onChange={(event) =>
                    setProfile({ ...profile, lastName: event.target.value })
                  }
                  placeholder="Nama belakang MC"
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor="profile-physical" className={labelClass}>
                Deskripsi fisik
              </label>
              <textarea
                id="profile-physical"
                value={profile.physicalDescription}
                onChange={(event) =>
                  setProfile({ ...profile, physicalDescription: event.target.value })
                }
                placeholder="Penampilan MC di Another Universe"
                rows={3}
                className={`${inputClass} resize-none leading-relaxed`}
              />
            </div>
            <div>
              <label htmlFor="profile-personality" className={labelClass}>
                Personalitas
              </label>
              <textarea
                id="profile-personality"
                value={profile.personality}
                onChange={(event) =>
                  setProfile({ ...profile, personality: event.target.value })
                }
                placeholder="Sifat dan gaya MC"
                rows={3}
                className={`${inputClass} resize-none leading-relaxed`}
              />
            </div>
            <div>
              <label htmlFor="profile-other" className={labelClass}>
                Deskripsi lain (bebas)
              </label>
              <textarea
                id="profile-other"
                value={profile.otherDescription}
                onChange={(event) =>
                  setProfile({ ...profile, otherDescription: event.target.value })
                }
                placeholder="Fantasi, kekuatan, superpower, latar khusus"
                rows={3}
                className={`${inputClass} resize-none leading-relaxed`}
              />
            </div>
            <div>
              <label htmlFor="profile-status" className={labelClass}>
                Status
              </label>
              <input
                id="profile-status"
                value={profile.status}
                onChange={(event) =>
                  setProfile({ ...profile, status: event.target.value })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="profile-bio" className={labelClass}>
                Bio
              </label>
              <textarea
                id="profile-bio"
                value={profile.bio}
                onChange={(event) =>
                  setProfile({ ...profile, bio: event.target.value })
                }
                rows={3}
                className={`${inputClass} resize-none leading-relaxed`}
              />
            </div>
            <button
              type="submit"
              className="au-btn-3d rounded-[10px] px-4 py-3 text-sm font-bold"
            >
              Simpan Profile
            </button>
          </form>
        ) : null}
      </section>

      <section className="au-enter au-enter-2 grid grid-cols-3 gap-3">
        {stats.map(({ icon: Icon, label, value }) => (
          <div key={label} className="au-glass px-3 py-4 text-center">
            <Icon className="mx-auto h-5 w-5 text-zinc-400" />
            <p className="mt-2 text-xl font-bold text-zinc-50">{value}</p>
            <p className="au-mono-label mt-1 text-[8px] text-zinc-500">
              {label}
            </p>
          </div>
        ))}
      </section>

      <section className="au-glass au-enter au-enter-3 overflow-hidden">
        {SETTINGS.map(({ icon: Icon, label, note }, index) => (
          <button
            key={label}
            type="button"
            className={`flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-white/[0.04] ${
              index > 0 ? "border-t border-white/8" : ""
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/6 text-zinc-300">
              <Icon className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-zinc-100">
                {label}
              </span>
              <span className="block text-xs text-zinc-500">{note}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" />
          </button>
        ))}
      </section>

      <button
        type="button"
        onClick={async () => {
          await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
          router.replace("/login");
          router.refresh();
        }}
        className="au-glass au-enter au-enter-3 inline-flex w-full items-center justify-center gap-2 px-4 py-3.5 text-sm font-bold text-zinc-100 transition hover:bg-white/[0.06]"
      >
        <LogOut className="h-4 w-4" />
        Keluar
      </button>
    </ScreenShell>
  );
}

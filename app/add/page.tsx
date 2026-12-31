"use client";

import { useState, type FormEvent } from "react";
import { BookOpen, Bot, Check } from "lucide-react";
import { ScreenShell } from "@/components/app/ui";
import { StoryEntryLink } from "@/components/story/StoryEntryLink";

const inputClass =
  "w-full rounded-[10px] border border-white/12 bg-black/40 px-3.5 py-3 text-sm text-zinc-50 placeholder:text-zinc-600 backdrop-blur-md transition focus:border-white/45 focus:outline-none focus:ring-2 focus:ring-white/15";
const labelClass = "au-mono-label mb-2 block text-[10px] text-zinc-400";

export default function AddFriendPage() {
  const [fullName, setFullName] = useState("");
  const [physicalDescription, setPhysicalDescription] = useState("");
  const [personality, setPersonality] = useState("");
  const [mentalState, setMentalState] = useState("");
  const [relationship, setRelationship] = useState("");
  const [nationality, setNationality] = useState("");
  const [otherDescription, setOtherDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; fullName: string } | null>(
    null
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!fullName.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/characters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          physicalDescription,
          personality,
          mentalState,
          relationship,
          nationality,
          otherDescription,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.character) {
        throw new Error(data?.error || "Gagal membuat teman AI.");
      }
      setCreated(data.character);
      setFullName("");
      setPhysicalDescription("");
      setPersonality("");
      setMentalState("");
      setRelationship("");
      setNationality("");
      setOtherDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat teman AI.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScreenShell
      eyebrow="Another Universe"
      title="Tambah Teman AI"
      subtitle="Buat karakter baru. Dia wajib Story Mode dulu sebelum bisa dichat."
    >
      <form
        onSubmit={handleSubmit}
        className="au-glass au-enter au-enter-1 flex flex-col gap-5 px-5 py-6"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-dashed border-white/30 bg-white/5 text-zinc-300">
            <Bot className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-100">Karakter baru</p>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
              Tersimpan di database. Chat terkunci sampai satu event Story
              Mode selesai.
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="full-name" className={labelClass}>
            Nama lengkap
          </label>
          <input
            id="full-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Contoh: Laura Evergreen"
            required
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="physical" className={labelClass}>
            Deskripsi fisik
          </label>
          <textarea
            id="physical"
            value={physicalDescription}
            onChange={(e) => setPhysicalDescription(e.target.value)}
            placeholder="Rambut, mata, postur, gaya berpakaian, ciri khas"
            rows={3}
            className={`${inputClass} resize-none leading-relaxed`}
          />
        </div>

        <div>
          <label htmlFor="personality" className={labelClass}>
            Personalitas
          </label>
          <textarea
            id="personality"
            value={personality}
            onChange={(e) => setPersonality(e.target.value)}
            placeholder="Sifat, gaya bicara, kebiasaan, hal yang disukai dan dibenci"
            rows={4}
            className={`${inputClass} resize-none leading-relaxed`}
          />
        </div>

        <div>
          <label htmlFor="mental" className={labelClass}>
            Mental state saat ini
          </label>
          <textarea
            id="mental"
            value={mentalState}
            onChange={(e) => setMentalState(e.target.value)}
            placeholder="Contoh: gelisah dan aktif malam hari, begadang sampai dini hari, tidur siang"
            rows={2}
            className={`${inputClass} resize-none leading-relaxed`}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="relationship" className={labelClass}>
              Hubungan denganmu (opsional)
            </label>
            <input
              id="relationship"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="Contoh: teman sekelas lama"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="nationality" className={labelClass}>
              Nasionalitas (opsional)
            </label>
            <input
              id="nationality"
              value={nationality}
              onChange={(e) => setNationality(e.target.value)}
              placeholder="Contoh: Indonesia"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="other-description" className={labelClass}>
            Deskripsi lain (bebas, opsional)
          </label>
          <textarea
            id="other-description"
            value={otherDescription}
            onChange={(e) => setOtherDescription(e.target.value)}
            placeholder="Fantasi, kekuatan, superpower, latar khusus, apa pun di universe ini"
            rows={3}
            className={`${inputClass} resize-none leading-relaxed`}
          />
        </div>

        {error ? <p className="text-sm text-zinc-200">{error}</p> : null}

        <button
          type="submit"
          disabled={!fullName.trim() || saving}
          className="au-btn-3d rounded-[10px] px-4 py-3.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? "Menciptakan karakter..." : "Buat Teman AI"}
        </button>
      </form>

      {created ? (
        <div className="au-glass au-enter flex flex-wrap items-center gap-3 px-4 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-950">
            <Check className="h-5 w-5" />
          </span>
          <p className="min-w-0 flex-1 text-sm text-zinc-300">
            <strong className="text-zinc-50">{created.fullName}</strong> sudah
            tinggal di Another Universe. Mulai dari Story Mode dulu.
          </p>
          <StoryEntryLink
            href={`/story/${created.id}`}
            personaName={created.fullName.split(" ")[0]}
            className="au-btn-3d inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-sm font-bold"
          >
            <BookOpen className="h-4 w-4" />
            Story Mode
          </StoryEntryLink>
        </div>
      ) : null}
    </ScreenShell>
  );
}

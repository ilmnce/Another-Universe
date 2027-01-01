"use client";

import { Suspense, use, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Camera, Lock, MapPin, MessageCircle, Pencil, Trash2, X } from "lucide-react";
import { compressAvatarFile } from "@/lib/image";
import { slugifyPersona } from "@/lib/ai-friends";
import { usePresence } from "@/components/app/usePresence";
import { StoryEntryLink } from "@/components/story/StoryEntryLink";

interface Character {
  id: string;
  fullName: string;
  physicalDescription: string;
  personality: string;
  mentalState: string;
  relationship: string;
  nationality: string;
  otherDescription?: string;
  chatUnlocked: boolean;
  avatarUrl?: string | null;
  rhythm?: { label: string };
}

interface Relationship {
  closeness: number | null;
  moodLabel: string;
  relationshipLabel: string;
  moodProfileLabel: string;
  unknowable: boolean;
}

interface World {
  location: string | null;
  known: boolean;
}

function Field({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div>
      <p className="au-mono-label text-[10px] text-zinc-500">{label}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">{value}</p>
    </div>
  );
}

function CharacterProfileInner({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: rawSlug } = use(params);
  const slug = slugifyPersona(decodeURIComponent(rawSlug));
  const [character, setCharacter] = useState<Character | null | undefined>(
    undefined
  );
  const [world, setWorld] = useState<World | null>(null);
  const [relationship, setRelationship] = useState<Relationship | null>(null);
  const [editing, setEditing] = useState(false);
  const { presence } = usePresence(null, slug);

  useEffect(() => {
    fetch(`/api/characters?slug=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setCharacter(d?.character ?? null);
        setWorld(d?.world ?? null);
        setRelationship(d?.relationship ?? null);
      })
      .catch(() => setCharacter(null));
  }, [slug]);

  if (character === undefined) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="au-mono-label au-loading-negative animate-pulse text-[11px]">
          Another Universe
        </p>
      </main>
    );
  }

  if (!character) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-10 text-center">
        <div className="au-glass au-depth au-enter flex w-full flex-col items-center px-6 py-8">
          <h1 className="text-2xl font-bold text-zinc-50">
            Tidak ada di semesta ini
          </h1>
          <Link
            href="/friends"
            className="au-btn-3d mt-6 inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke Teman AI
          </Link>
        </div>
      </main>
    );
  }

  const isLaura = character.id === "laura";
  const isExperimental = character.id === "lily-experimental";
  const statusLabel = character.chatUnlocked
    ? `${presence?.label ?? "Online"}${
        world?.known && world.location ? ` · ${world.location}` : ""
      }`
    : "Chat terkunci · Story Mode dulu";

  return (
    <main className="relative z-10 mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pt-6 pb-28">
      <Link
        href="/friends"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Teman AI
      </Link>

      <section className="au-glass au-depth au-enter flex flex-col items-center px-6 py-8 text-center">
        {character.avatarUrl || isLaura ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={character.avatarUrl || "/laura-avatar.jpg"}
            alt={character.fullName}
            className="h-24 w-24 rounded-full object-cover grayscale ring-2 ring-white/35 shadow-[0_0_28px_rgba(255,255,255,0.18)]"
          />
        ) : (
          <span className="flex h-24 w-24 items-center justify-center rounded-full border border-white/25 bg-white/5 text-3xl font-bold text-zinc-100">
            {character.fullName.charAt(0).toUpperCase()}
          </span>
        )}
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-zinc-50">
          {character.fullName}
        </h1>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
          {character.chatUnlocked ? (
            <MapPin className="h-3.5 w-3.5" />
          ) : (
            <Lock className="h-3.5 w-3.5" />
          )}
          {statusLabel}
        </p>

        <div className="mt-6 flex w-full flex-wrap justify-center gap-2.5">
          {character.chatUnlocked ? (
            <Link
              href={`/chat/${character.id}`}
              className="au-btn-3d inline-flex items-center gap-2 rounded-[10px] px-5 py-3 text-sm font-bold"
            >
              <MessageCircle className="h-4 w-4" /> Message
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-500"
            >
              <Lock className="h-4 w-4" /> Message terkunci
            </span>
          )}
          {!isLaura && !isExperimental ? (
            <button
              type="button"
              onClick={() => setEditing((value) => !value)}
              className="inline-flex items-center gap-2 rounded-[10px] border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-100 backdrop-blur-md transition hover:border-white/45 hover:bg-white/10"
            >
              <Pencil className="h-4 w-4" /> Edit profil
            </button>
          ) : null}
          <StoryEntryLink
            href={`/story/${character.id}`}
            personaName={character.fullName.split(" ")[0]}
            className="inline-flex items-center gap-2 rounded-[10px] border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-100 backdrop-blur-md transition hover:border-white/45 hover:bg-white/10"
          >
            <BookOpen className="h-4 w-4" /> Story
          </StoryEntryLink>
        </div>
      </section>

      {editing && !isLaura && !isExperimental ? (
        <EditCharacterForm
          character={character}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            setCharacter(updated);
            setEditing(false);
          }}
        />
      ) : null}

      <section className="au-glass au-enter au-enter-1 mt-4 flex flex-col gap-5 px-6 py-6">
        {relationship ? (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="au-mono-label text-[10px] text-zinc-500">Mood</p>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-zinc-100">
{relationship.moodLabel}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {relationship.moodProfileLabel}
              </p>
            </div>
            <div>
              <p className="au-mono-label text-[10px] text-zinc-500">Relationship</p>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-zinc-100">
                {relationship.unknowable
                  ? "???"
                  : relationship.relationshipLabel}
              </p>
              {!relationship.unknowable && relationship.closeness !== null ? (
                <p className="mt-0.5 text-xs text-zinc-500">
                  Kedekatan {relationship.closeness}/100
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
        <Field label="Ritme hidup" value={character.rhythm?.label} />
        <Field label="Deskripsi fisik" value={character.physicalDescription} />
        <Field label="Personalitas" value={character.personality} />
        <Field label="Mental state saat ini" value={character.mentalState} />
        <Field label="Hubungan denganmu" value={character.relationship} />
        <Field label="Nasionalitas" value={character.nationality} />
        <Field label="Deskripsi lain" value={character.otherDescription} />
        {!character.physicalDescription &&
        !character.mentalState &&
        !character.relationship &&
        !character.nationality &&
        !character.otherDescription ? (
          <p className="text-sm leading-relaxed text-zinc-400">
            Teman AI pertama di Another Universe. Kenali dia lewat chat dan
            Story Mode.
          </p>
        ) : null}
      </section>
    </main>
  );
}


const inputClass =
  "w-full rounded-[10px] border border-white/12 bg-black/40 px-3.5 py-3 text-sm text-zinc-50 placeholder:text-zinc-600 backdrop-blur-md transition focus:border-white/45 focus:outline-none focus:ring-2 focus:ring-white/15";
const labelClass = "au-mono-label mb-2 block text-[10px] text-zinc-400";

function EditCharacterForm({
  character,
  onCancel,
  onSaved,
}: {
  character: Character;
  onCancel: () => void;
  onSaved: (character: Character) => void;
}) {
  const [fullName, setFullName] = useState(character.fullName);
  const [physicalDescription, setPhysicalDescription] = useState(character.physicalDescription);
  const [personality, setPersonality] = useState(character.personality);
  const [mentalState, setMentalState] = useState(character.mentalState);
  const [relationship, setRelationship] = useState(character.relationship);
  const [nationality, setNationality] = useState(character.nationality);
  const [otherDescription, setOtherDescription] = useState(character.otherDescription ?? "");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(character.avatarUrl ?? null);
  const [avatarData, setAvatarData] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Foto harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Foto terlalu besar, maksimal 8 MB sebelum dikompres.");
      return;
    }
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarData(compressed);
      setAvatarPreview(compressed);
      setRemoveAvatar(false);
      setError(null);
    } catch {
      setError("Foto gagal diproses, coba foto lain.");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving || fullName.trim().length < 2) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/characters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: character.id,
          fullName,
          physicalDescription,
          personality,
          mentalState,
          relationship,
          nationality,
          otherDescription,
          ...(avatarData ? { avatarData } : {}),
          ...(removeAvatar ? { removeAvatar: true } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.character) {
        throw new Error(data?.error || "Gagal menyimpan perubahan.");
      }
      onSaved(data.character);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan perubahan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="au-glass au-enter mt-4 flex flex-col gap-5 px-6 py-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-zinc-50">Edit profil teman</h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Batal edit"
          className="rounded-full p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-4">
        {avatarPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarPreview}
            alt={fullName}
            className="h-20 w-20 rounded-full object-cover grayscale ring-2 ring-white/35"
          />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-full border border-white/25 bg-white/5 text-2xl font-bold text-zinc-100">
            {fullName.charAt(0).toUpperCase() || "?"}
          </span>
        )}
        <div className="flex flex-col items-start gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-[10px] border border-white/20 bg-white/5 px-3.5 py-2 text-sm font-semibold text-zinc-100 transition hover:border-white/45 hover:bg-white/10"
          >
            <Camera className="h-4 w-4" />
            {avatarPreview ? "Ganti foto" : "Unggah foto"}
          </button>
          {avatarPreview ? (
            <button
              type="button"
              onClick={() => {
                setAvatarPreview(null);
                setAvatarData(null);
                setRemoveAvatar(true);
              }}
              className="inline-flex items-center gap-2 rounded-[10px] px-3.5 py-2 text-sm font-medium text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100"
            >
              <Trash2 className="h-4 w-4" /> Hapus foto
            </button>
          ) : null}
          <p className="text-xs text-zinc-500">
            JPG, PNG, atau WebP. Dipotong persegi dan dikompres otomatis.
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="edit-full-name" className={labelClass}>Nama lengkap</label>
        <input id="edit-full-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required className={inputClass} />
      </div>
      <div>
        <label htmlFor="edit-physical" className={labelClass}>Deskripsi fisik</label>
        <textarea id="edit-physical" value={physicalDescription} onChange={(e) => setPhysicalDescription(e.target.value)} rows={3} className={`${inputClass} resize-none leading-relaxed`} />
      </div>
      <div>
        <label htmlFor="edit-personality" className={labelClass}>Personalitas</label>
        <textarea id="edit-personality" value={personality} onChange={(e) => setPersonality(e.target.value)} rows={4} className={`${inputClass} resize-none leading-relaxed`} />
      </div>
      <div>
        <label htmlFor="edit-mental" className={labelClass}>Mental state saat ini</label>
        <textarea id="edit-mental" value={mentalState} onChange={(e) => setMentalState(e.target.value)} rows={2} className={`${inputClass} resize-none leading-relaxed`} />
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
          Ritme online mengikuti personalitas dan mental state. Contoh, aktif malam hari dan begadang membuat dia hidup di malam dan tidur siang.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="edit-relationship" className={labelClass}>Hubungan denganmu (opsional)</label>
          <input id="edit-relationship" value={relationship} onChange={(e) => setRelationship(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="edit-nationality" className={labelClass}>Nasionalitas (opsional)</label>
          <input id="edit-nationality" value={nationality} onChange={(e) => setNationality(e.target.value)} className={inputClass} />
        </div>
      </div>
      <div>
        <label htmlFor="edit-other" className={labelClass}>Deskripsi lain (bebas, opsional)</label>
        <textarea id="edit-other" value={otherDescription} onChange={(e) => setOtherDescription(e.target.value)} rows={3} className={`${inputClass} resize-none leading-relaxed`} />
      </div>

      {error ? <p className="text-sm text-zinc-200">{error}</p> : null}

      <div className="flex flex-wrap gap-2.5">
        <button
          type="submit"
          disabled={saving || fullName.trim().length < 2}
          className="au-btn-3d rounded-[10px] px-5 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? "Menyimpan..." : "Simpan perubahan"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-[10px] border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-200 transition hover:border-white/45 hover:bg-white/10"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

export default function CharacterProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center">
          <p className="au-mono-label au-loading-negative animate-pulse text-[11px]">
            Another Universe
          </p>
        </main>
      }
    >
      <CharacterProfileInner params={params} />
    </Suspense>
  );
}

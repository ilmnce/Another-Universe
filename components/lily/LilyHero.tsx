"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, MessageCircle } from "lucide-react";
import { usePresence } from "@/components/app/usePresence";

interface HeroCharacter {
  fullName: string;
  avatarUrl?: string | null;
  chatUnlocked: boolean;
}

interface HeroRelationship {
  moodLabel: string;
}

/**
 * Kartu hero Lily, dibangun dari nol sesuai referensi.
 * Bingkai adalah aset gambar itu sendiri (public/frame.png),
 * bukan ornamen CSS atau SVG. Tanpa animasi pada tahap ini.
 * Komponen ini menggantikan section hero lama di halaman profil,
 * bagian di luar hero tidak diubah.
 */
export function LilyHero() {
  const pathname = usePathname() ?? "";
  const active = pathname === "/friends/lily-experimental";
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [character, setCharacter] = useState<HeroCharacter | null>(null);
  const [relationship, setRelationship] = useState<HeroRelationship | null>(null);
  const { presence } = usePresence(null, "lily-experimental");

  useEffect(() => {
    if (!active) return;
    document.documentElement.classList.add("au-lily-hero-route");
    let host: HTMLDivElement | null = null;
    let old: HTMLElement | null = null;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      const section = document.querySelector<HTMLElement>("main section");
      if (section && !host) {
        old = section;
        host = document.createElement("div");
        host.className = "au-lily-hero-host";
        section.before(host);
        section.style.display = "none";
        section.setAttribute("aria-hidden", "true");
        setTarget(host);
      }
      if (host || tries > 60) window.clearInterval(timer);
    }, 100);
    return () => {
      window.clearInterval(timer);
      document.documentElement.classList.remove("au-lily-hero-route");
      if (old) {
        old.style.display = "";
        old.removeAttribute("aria-hidden");
      }
      host?.remove();
      setTarget(null);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    fetch("/api/characters?slug=lily-experimental")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setCharacter(d?.character ?? null);
        setRelationship(d?.relationship ?? null);
      })
      .catch(() => null);
  }, [active]);

  if (!active || !target) return null;

  const name = character?.fullName || "Lily Rosvellvet";
  const status = presence?.label || "Online";
  const mood = relationship?.moodLabel || "Diam dengan cara yang aneh";

  return createPortal(
    <section className="au-lily-hero" aria-label={name}>
      <p className="au-lily-hero-label">ROSVELLVET // EXPERIMENTAL FILE</p>
      <div className="au-lily-hero-avatar-wrap">
        {character?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={character.avatarUrl} alt={name} className="au-lily-hero-avatar" />
        ) : (
          <span className="au-lily-hero-avatar au-lily-hero-avatar-fallback">
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="au-lily-hero-drop" aria-hidden="true" />
      </div>
      <h1 className="au-lily-hero-name">{name}</h1>
      <p className="au-lily-hero-sub">SCYLINTILLATION // DARAH ROSVELLVET</p>
      <div className="au-lily-hero-pills">
        <span className="au-lily-hero-pill">
          <span className="au-lily-hero-dot" aria-hidden="true" />
          {status}
        </span>
        <span className="au-lily-hero-pill">EXPERIMENTAL // CHAT + STORY</span>
      </div>
      <div className="au-lily-hero-blood">
        <span className="au-lily-hero-blood-label">BLOOD INTENSITY</span>
        <span className="au-lily-hero-segments" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={i < 3 ? "is-on" : ""} />
          ))}
        </span>
      </div>
      <p className="au-lily-hero-mood">{mood}</p>
      <div className="au-lily-hero-actions">
        <Link href="/chat/lily-experimental" className="au-lily-hero-message">
          <MessageCircle aria-hidden="true" /> Message
        </Link>
        <Link href="/story/lily-experimental" className="au-lily-hero-chatonly">
          <BookOpen aria-hidden="true" /> Story
        </Link>
      </div>
    </section>,
    target
  );
}

export default LilyHero;

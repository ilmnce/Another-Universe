"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Lily3D } from "./Lily3D";

/**
 * Lapisan kedalaman Lily dan pengatur hemat animasi global.
 *
 * Visual: bloodmoon dan aura di belakang konten, veins dan grain di
 * lapisan depan tepi layar, parallax halus mengikuti pointer atau
 * sentuhan. Semua lapisan pointer-events none dan bagian tengah
 * layar dibiarkan bersih supaya teks tidak pernah tertutup efek.
 *
 * Hemat: animasi dijeda saat tab tidak terlihat dan saat kartu di
 * luar layar (IntersectionObserver), parallax hanya berjalan selama
 * pointer bergerak lalu berhenti sendiri. Reduced motion hanya
 * memperlambat dan mengecilkan gerak, tidak membekukan darah.
 */
export function LilyDepth() {
  const pathname = usePathname() ?? "";
  const isLilyRoute = /^\/(chat|friends|story)\/(lily|lumi)/.test(pathname);
  const isExperimental = pathname.includes("lily-experimental");
  const isChat = pathname.startsWith("/chat/");
  const isProfile = /^\/friends\/(lily|lumi)/.test(pathname);

  useEffect(() => {
    const root = document.documentElement;
    // Chat Lily bersih monokrom tanpa tema merah, tema hanya
    // untuk kartu profil dan story.
    root.classList.toggle("au-lily-route", isLilyRoute && !isChat);
    root.classList.toggle("au-lumi-route", isExperimental);
    return () => {
      root.classList.remove("au-lily-route", "au-lumi-route");
    };
  }, [isLilyRoute, isExperimental, isChat]);

  useEffect(() => {
    const root = document.documentElement;

    function onVisibility() {
      root.classList.toggle("au-tab-hidden", document.hidden);
    }
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);

    // Jeda animasi kartu dan efek yang sedang di luar layar.
    const observed = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle("au-offscreen", !entry.isIntersecting);
        }
      },
      { rootMargin: "90px 0px" }
    );

    function tagAndObserve() {
      document
        .querySelectorAll(".au-glass, .lily-blood, .au-lily-card")
        .forEach((el) => {
          if (!observed.has(el)) {
            observed.add(el);
            io.observe(el);
          }
        });

      // Tandai panel profil Lily supaya CSS depth bisa menargetnya
      // tanpa mengubah berkas halaman profil itu sendiri.
      if (/^\/friends\/(lily|lumi)/.test(pathname)) {
        const sections = document.querySelectorAll("main section");
        sections.forEach((section, index) => {
          section.classList.add("au-lily-panel");
          if (index === 0) {
            section.classList.add("au-lily-profile-card");
            section.querySelector("h1")?.classList.add("au-lily-name");
            section.querySelector("img")?.classList.add("au-lily-avatar");
          }
        });
      }

      // Nama tampilnya Lily Rosvellvet. Jaring
      // pengaman untuk label lama yang masih tertulis di permukaan
      // profil, header, dan tautan kartu, bukan isi pesan chat.
      if (isExperimental || pathname === "/" || pathname === "/friends") {
        const scopes = document.querySelectorAll(
          'h1, header, a[href*="lily-experimental"]'
        );
        scopes.forEach((scope) => {
          const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
          let node = walker.nextNode();
          while (node) {
            if (
              node.textContent?.includes("Lily Experimental") ||
              node.textContent?.includes("Lumi Rosvellvet")
            ) {
              node.textContent = node.textContent
                .replaceAll("Lily Experimental", "Lily Rosvellvet")
                .replaceAll("Lumi Rosvellvet", "Lily Rosvellvet");
            }
            if (node.textContent?.includes("Experimental · Chat saja")) {
              node.textContent = node.textContent.replaceAll(
                "Experimental · Chat saja",
                "Lily · Chat saja"
              );
            }
            node = walker.nextNode();
          }
        });
      }
    }

    let scanQueued = false;
    function queueScan() {
      if (scanQueued || document.hidden) return;
      scanQueued = true;
      requestAnimationFrame(() => {
        scanQueued = false;
        tagAndObserve();
      });
    }
    queueScan();
    const mo = new MutationObserver(queueScan);
    mo.observe(document.body, { childList: true, subtree: true });

    // Parallax: target dari pointer atau sentuhan, dihaluskan dengan
    // lerp, dan rAF berhenti begitu posisi sudah menetap.
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ease = reduced ? 0.03 : 0.065;

    function step() {
      raf = 0;
      if (document.hidden) return;
      cx += (tx - cx) * ease;
      cy += (ty - cy) * ease;
      root.style.setProperty("--au-px", cx.toFixed(3));
      root.style.setProperty("--au-py", cy.toFixed(3));
      if (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002) {
        raf = requestAnimationFrame(step);
      }
    }
    function kick() {
      if (!raf && !document.hidden) raf = requestAnimationFrame(step);
    }
    function onPointer(e: PointerEvent) {
      if (e.pointerType === "touch") return;
      tx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      ty = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      kick();
    }
    function onTouch(e: TouchEvent) {
      const touch = e.touches[0];
      if (!touch) return;
      tx = ((touch.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2) * 0.7;
      ty = ((touch.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2) * 0.7;
      kick();
    }
    function onLeave() {
      tx = 0;
      ty = 0;
      kick();
    }
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("touchstart", onTouch, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      root.classList.remove("au-tab-hidden");
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchstart", onTouch);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [pathname, isExperimental]);

  if (!isLilyRoute || isChat) return null;

  // Kartu profil Lily: satu adegan 3D WebGL saja. Bingkai, bloodmoon,
  // genangan, dan droplet semuanya 3D di kanvas itu, tidak ada lagi
  // aset latar berbingkai, droplet gambar, veins, atau shader datar
  // yang menumpuk jadi border ganda.
  if (isProfile) {
    return <Lily3D />;
  }

  return (
    <>
      <div className="au-lily-depth" aria-hidden="true">
        <div className="au-lily-aura" />
        <div className="au-lily-moon" />
        <div className="au-lily-mist" />
        <div className="au-lily-vignette" />
      </div>
      <div className="au-lily-front" aria-hidden="true">
        <div className="au-lily-grain" />
      </div>
    </>
  );
}

export default LilyDepth;

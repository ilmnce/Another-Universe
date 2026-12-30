"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Live background Another Universe: black hole monochrome gelap.
 * - event horizon hitam pekat, photon ring putih tipis, accretion disk
 *   miring perspective yang berputar dengan doppler brightness
 * - partikel dan debris tersedot spiral masuk, bintang latar drift ke
 *   arah pusat dan memanjang dekat disk, jet kutub tipis
 * - dynamic pulse: denyut ritme gabungan beberapa gelombang, sesekali
 *   pulse besar merambat keluar seperti gelombang gravitasi, intensitas
 *   disk dan kecepatan partikel mengikuti pulse
 * - home lebih dramatis, chat lebih redup supaya bubble tetap terbaca
 * Performa: canvas rAF, partikel dibatasi di mobile, pause saat tab
 * tidak aktif, prefers-reduced-motion tidak mematikan animasi, hanya memperlambatnya.
 */
export function Ambient3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pathname = usePathname();
  const isChat = pathname?.startsWith("/chat") ?? false;
  const isStory = pathname?.startsWith("/story") ?? false;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1 : isChat ? 1.25 : 1.5);
    // Story diredupkan sedikit lebih dari chat supaya teks narasi panjang
    // tetap nyaman dibaca di atas ring black hole.
    const dim = isChat ? 0.42 : isStory ? 0.55 : 1;
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = true;
    let mx = 0;
    let my = 0;
    let tx = 0;
    let ty = 0;
    let px = -9999;
    let py = -9999;
    let spinBoost = 0;
    let diskAngle = 0;

    type Star = { x: number; y: number; z: number; r: number; tw: number };
    type DiskP = { a: number; rf: number; sp: number; s: number; tw: number };
    type Infall = { a: number; r: number; sp: number; s: number };
    type Wave = { r: number; a: number; sp: number };
    type Debris = { x: number; y: number; vx: number; vy: number; life: number; max: number };
    let stars: Star[] = [];
    let disk: DiskP[] = [];
    let infall: Infall[] = [];
    let waves: Wave[] = [];
    let debris: Debris[] = [];
    let nextWave = 1800;
    let nextDebris = 3000;
    let glitchUntil = 0;
    let glitchPower = 0;
    let nextGlitch = 2600;
    // Kualitas adaptif: 0 penuh, 1 sedang, 2 ringan, 3 paling ringan.
    let quality = coarse ? 1 : 0;
    let frameEma = 16;
    let slowFrames = 0;
    let lastQualityChange = 0;

    function bhCenter() {
      const mobile = w < 640;
      // Black hole di tengah layar sebagai pusat background, di belakang
      // konten. Disk utuh: radius dibatasi supaya tepi disk tidak
      // kepotong layar di lebar berapa pun.
      if (mobile) {
        const R = Math.max(34, Math.min(58, w * 0.145)) * (isChat ? 0.85 : 1);
        return { cx: w / 2 - mx * 5, cy: h * 0.42 - my * 4, R };
      }
      const R = Math.max(52, Math.min(150, Math.min(w, h) * (isChat ? 0.085 : 0.12)));
      return { cx: w / 2 - mx * 12, cy: h * 0.44 - my * 8, R };
    }

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = Math.floor(w * dpr);
      canvas!.height = Math.floor(h * dpr);
      canvas!.style.width = `${w}px`;
      canvas!.style.height = `${h}px`;
      const mobile = w < 640;
      const starCount = Math.min(mobile ? 80 : 170, Math.floor((w * h) / 13000));
      stars = Array.from({ length: starCount }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        z: 0.15 + Math.pow(Math.random(), 1.5) * 0.85,
        r: 0.4 + Math.random() * 1.4,
        tw: Math.random() * Math.PI * 2,
      }));
      disk = Array.from({ length: mobile ? 210 : 440 }, () => {
        const rf = 1.18 + Math.pow(Math.random(), 1.6) * 1.9;
        return {
          a: Math.random() * Math.PI * 2,
          rf,
          sp: 0.9 / Math.pow(rf, 1.5),
          s: 0.6 + Math.random() * 1.7,
          tw: Math.random() * Math.PI * 2,
        };
      });
      infall = Array.from({ length: mobile ? 26 : 56 }, () => ({
        a: Math.random() * Math.PI * 2,
        r: 2.2 + Math.random() * 4.5,
        sp: 0.5 + Math.random() * 0.9,
        s: 0.6 + Math.random() * 1.4,
      }));
    }

    function onPointer(e: PointerEvent) {
      tx = (e.clientX / Math.max(w, 1) - 0.5) * 2;
      ty = (e.clientY / Math.max(h, 1) - 0.5) * 2;
      px = e.clientX;
      py = e.clientY;
    }
    function onLeave() { px = -9999; py = -9999; tx = 0; ty = 0; }

    // Denyut dinamis: gabungan gelombang beda frekuensi, tidak monoton.
    function pulse(t: number) {
      return (
        0.5 +
        0.28 * Math.sin(t * 0.0016) +
        0.14 * Math.sin(t * 0.0043 + 1.7) +
        0.08 * Math.sin(t * 0.011 + 0.4)
      );
    }

    let last = 0;
    let lastDrawn = 0;
    function draw(t: number) {
      if (!running) return;
      // Cap frame: chat dan kualitas ringan cukup 30fps, tetap terasa hidup.
      const minFrame = isChat || quality >= 2 ? 33 : quality === 1 ? 22 : 0;
      if (minFrame && t - lastDrawn < minFrame) { raf = requestAnimationFrame(draw); return; }
      const rawDt = t - last || 16;
      lastDrawn = t;
      if (rawDt < 100) {
        frameEma = frameEma * 0.92 + rawDt * 0.08;
        if (frameEma > 26 && quality < 3 && t - lastQualityChange > 2500) {
          if (++slowFrames > 45) { quality++; slowFrames = 0; lastQualityChange = t; }
        } else slowFrames = Math.max(0, slowFrames - 1);
      }
      const dt = Math.min(50, rawDt);
      const step = (dt / 16.7) * (reduced ? 0.32 : 1);
      last = t;
      mx += (tx - mx) * 0.035;
      my += (ty - my) * 0.035;
      const { cx, cy, R } = bhCenter();
      const mobile = w < 640;
      const p = pulse(t * (reduced ? 0.4 : 1));
      const horizonR = R * (1 + (p - 0.5) * 0.045);

      // Pointer dekat pusat mempercepat putaran disk.
      const pd = Math.hypot(px - cx, py - cy);
      const boostTarget = px > -100 && pd < R * 4 ? (1 - pd / (R * 4)) * 1.6 : 0;
      spinBoost += (boostTarget - spinBoost) * 0.05;
      const spin = (0.55 + p * 0.75 + spinBoost) * step;
      diskAngle += 0.004 * spin;

      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);

      // Halo lensing redup di sekeliling black hole.
      const haloR = R * (mobile ? 3.4 : 5.2);
      const halo = ctx!.createRadialGradient(cx, cy, horizonR * 0.6, cx, cy, haloR);
      halo.addColorStop(0, `rgba(255,255,255,${(0.10 * dim * (0.6 + p * 0.7)).toFixed(3)})`);
      halo.addColorStop(0.35, `rgba(255,255,255,${(0.035 * dim).toFixed(3)})`);
      halo.addColorStop(1, "rgba(255,255,255,0)");
      ctx!.fillStyle = halo;
      ctx!.beginPath();
      ctx!.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx!.fill();

      // Bintang latar: drift tersedot ke pusat, memanjang dekat disk.
      const drawFrac = quality === 0 ? 1 : quality === 1 ? 0.75 : quality === 2 ? 0.5 : 0.35;
      const starLimit = Math.floor(stars.length * drawFrac);
      for (let si = 0; si < starLimit; si++) { const s = stars[si];
        const dx = cx - s.x;
        const dy = cy - s.y;
        const d = Math.hypot(dx, dy) || 1;
        {
          const pull = (0.015 + 9000 / (d * d + 4000)) * s.z * step * (0.6 + p * 0.8);
          s.x += (dx / d) * pull;
          s.y += (dy / d) * pull;
          if (d < horizonR * 1.15) {
            // tertelan, lahir lagi di tepi acak
            const edge = Math.random() * Math.PI * 2;
            s.x = cx + Math.cos(edge) * Math.max(w, h) * 0.62;
            s.y = cy + Math.sin(edge) * Math.max(w, h) * 0.62;
          }
        }
        const twinkle = 0.45 + 0.55 * Math.sin(t * 0.0016 + s.tw);
        const alpha = (0.08 + 0.5 * s.z) * twinkle * (isChat || isStory ? 0.7 : 1);
        const stretch = d < R * 3.4 ? Math.min(14, (R * 3.4 - d) / R * 5) * s.z : 0;
        ctx!.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
        ctx!.lineWidth = s.r * s.z + 0.3;
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(s.x, s.y);
        ctx!.lineTo(s.x + (dx / d) * (stretch + 0.6), s.y + (dy / d) * (stretch + 0.6));
        ctx!.stroke();
      }

      // Gelombang gravitasi: pulse besar merambat keluar.
      if (t > nextWave) {
        waves.push({ r: horizonR * 1.2, a: 0.34, sp: 2.6 + Math.random() * 1.6 });
        nextWave = t + 4200 + Math.random() * 5200;
        // Glitch burst besar sinkron dengan pulse gelombang gravitasi.
        glitchUntil = t + 160 + Math.random() * 160;
        glitchPower = reduced ? 0.45 : 1;
      }
      if (t > nextGlitch) {
        glitchUntil = Math.max(glitchUntil, t + 70 + Math.random() * 110);
        glitchPower = Math.max(glitchPower, 0.35 + Math.random() * 0.4);
        nextGlitch = t + (reduced ? 6000 : coarse ? 4200 : 2400) + Math.random() * 5200;
      }
      waves = waves.filter((wv) => wv.a > 0.004);
      for (const wv of waves) {
        {
          wv.r += wv.sp * step * (1 + wv.r / (R * 6));
          wv.a *= Math.pow(mobile && wv.r > R * 3.2 ? 0.93 : 0.985, step);
        }
        ctx!.strokeStyle = `rgba(255,255,255,${(wv.a * dim * (mobile ? 0.55 : 1)).toFixed(3)})`;
        ctx!.lineWidth = 1.4;
        ctx!.beginPath();
        ctx!.ellipse(cx, cy, wv.r, wv.r * 0.94, 0, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.strokeStyle = `rgba(255,255,255,${(wv.a * 0.4 * dim).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.ellipse(cx, cy, wv.r * 0.93, wv.r * 0.87, 0, 0, Math.PI * 2);
        ctx!.stroke();
      }

      const squash = 0.30;
      const tilt = -0.10;

      function diskPoint(a: number, rf: number) {
        const effRf = mobile ? 1.18 + (rf - 1.18) * 0.8 : rf;
        const rr = horizonR * effRf;
        const ex = Math.cos(a) * rr;
        const ey = Math.sin(a) * rr * squash;
        return {
          x: cx + ex * Math.cos(tilt) - ey * Math.sin(tilt),
          y: cy + ex * Math.sin(tilt) + ey * Math.cos(tilt),
        };
      }

      const diskLimit = Math.floor(disk.length * drawFrac);
      function drawDiskHalf(front: boolean) {
        for (let di = 0; di < diskLimit; di++) { const dpt = disk[di];
          const behind = Math.sin(dpt.a) < 0;
          if (behind === front) continue;
          const pos = diskPoint(dpt.a, dpt.rf);
          const tail = diskPoint(dpt.a - 0.055 * dpt.sp * (1 + p), dpt.rf);
          // Doppler: sisi yang bergerak mendekat lebih terang.
          const doppler = 0.45 + 0.55 * Math.max(0, -Math.cos(dpt.a));
          const falloff = 1 / Math.pow(dpt.rf - 0.55, 1.35);
          const flicker = 0.75 + 0.25 * Math.sin(t * 0.006 + dpt.tw);
          const alpha = Math.min(0.7, falloff * doppler * flicker * (0.4 + p * 0.55)) * dim;
          ctx!.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
          ctx!.lineWidth = dpt.s * (front ? 1.15 : 0.9);
          ctx!.lineCap = "round";
          ctx!.beginPath();
          ctx!.moveTo(tail.x, tail.y);
          ctx!.lineTo(pos.x, pos.y);
          ctx!.stroke();
        }
      }


      // Disk partikel belakang, lalu horizon, lalu disk depan.
      drawDiskHalf(false);

      // Jet kutub: di mobile dihilangkan, terlihat seperti garis silang.
      const jetLen = R * (2.6 + p * 1.6);
      for (const side of mobile ? [] : [-1, 1]) {
        const g = ctx!.createLinearGradient(cx, cy, cx + tilt * jetLen * side, cy + side * jetLen);
        g.addColorStop(0, `rgba(255,255,255,${(0.16 * dim * (0.5 + p)).toFixed(3)})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx!.strokeStyle = g;
        ctx!.lineWidth = 2;
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(cx, cy + side * horizonR * 0.7);
        ctx!.lineTo(cx + tilt * jetLen * side, cy + side * jetLen);
        ctx!.stroke();
      }

      // Event horizon hitam pekat + photon ring.
      ctx!.beginPath();
      ctx!.arc(cx, cy, horizonR, 0, Math.PI * 2);
      ctx!.fillStyle = "#000000";
      ctx!.fill();
      const ringFlicker = t < glitchUntil ? 0.35 + Math.random() * 0.9 : 1;
      ctx!.strokeStyle = `rgba(255,255,255,${(0.92 * dim * (0.65 + p * 0.5) * ringFlicker).toFixed(3)})`;
      ctx!.lineWidth = 1.6;
      ctx!.beginPath();
      ctx!.arc(cx, cy, horizonR * 1.02, 0, Math.PI * 2);
      ctx!.stroke();
      ctx!.strokeStyle = `rgba(255,255,255,${(0.30 * dim * (0.6 + p * 0.7)).toFixed(3)})`;
      ctx!.lineWidth = 4;
      ctx!.beginPath();
      ctx!.arc(cx, cy, horizonR * 1.09, 0, Math.PI * 2);
      ctx!.stroke();

      drawDiskHalf(true);
      {
        for (const dpt of disk) dpt.a += 0.016 * dpt.sp * spin;
      }

      // Partikel tersedot spiral masuk.
      for (let fi = 0; fi < Math.floor(infall.length * drawFrac); fi++) { const f = infall[fi];
        {
          f.a += 0.02 * f.sp * spin * (2.4 / f.r);
          f.r -= 0.0045 * f.sp * step * (0.5 + p) * (3.2 / f.r);
          if (f.r < 1.16) {
            f.r = 3.4 + Math.random() * 3.4;
            f.a = Math.random() * Math.PI * 2;
          }
        }
        const pos = diskPoint(f.a, f.r);
        const tail = diskPoint(f.a - 0.09 * (2.6 / f.r), f.r + 0.05);
        const alpha = Math.min(0.8, 1.5 / f.r) * (0.5 + p * 0.7) * dim;
        ctx!.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
        ctx!.lineWidth = f.s;
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(tail.x, tail.y);
        ctx!.lineTo(pos.x, pos.y);
        ctx!.stroke();
      }

      // Debris sesekali jatuh masuk menggantikan shooting star.
      if (t > nextDebris) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.max(w, h) * 0.55;
        const sx = cx + Math.cos(ang) * dist;
        const sy = cy + Math.sin(ang) * dist * 0.7;
        debris.push({
          x: sx, y: sy,
          vx: (cx - sx) / 130, vy: (cy - sy) / 130,
          life: 0, max: 130,
        });
        nextDebris = t + 3800 + Math.random() * 6000;
      }
      debris = debris.filter((d) => d.life < d.max && Math.hypot(d.x - cx, d.y - cy) > horizonR * 1.05);
      for (const d of debris) {
        {
          d.life += step;
          const dx = cx - d.x;
          const dy = cy - d.y;
          const dist = Math.hypot(dx, dy) || 1;
          const acc = 2600 / (dist * dist + 600);
          d.vx += (dx / dist) * acc * step + (-dy / dist) * acc * 0.55 * step;
          d.vy += (dy / dist) * acc * step + (dx / dist) * acc * 0.55 * step;
          d.x += d.vx * step;
          d.y += d.vy * step;
        }
        const sp = Math.hypot(d.vx, d.vy) || 1;
        const tailLen = Math.min(90, 26 + sp * 9);
        const g = ctx!.createLinearGradient(d.x, d.y, d.x - (d.vx / sp) * tailLen, d.y - (d.vy / sp) * tailLen);
        g.addColorStop(0, `rgba(255,255,255,${(0.85 * dim).toFixed(3)})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx!.strokeStyle = g;
        ctx!.lineWidth = 1.8;
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(d.x, d.y);
        ctx!.lineTo(d.x - (d.vx / sp) * tailLen, d.y - (d.vy / sp) * tailLen);
        ctx!.stroke();
      }

      // Glitch monochrome: slice displacement, achromatic split di ring,
      // scanline tear, dan noise static halus. Singkat, tidak ganggu teks.
      if (t < glitchUntil && quality < 2) {
        const gp = glitchPower * dim;
        ctx!.save();
        ctx!.setTransform(1, 0, 0, 1, 0, 0);
        const slices = 3 + Math.floor(Math.random() * 4);
        for (let i = 0; i < slices; i++) {
          const sy = Math.random() * h;
          const sh = 2 + Math.random() * 26;
          const dx = (Math.random() - 0.5) * 46 * gp;
          ctx!.drawImage(canvas!, 0, sy * dpr, w * dpr, sh * dpr, dx * dpr, sy * dpr, w * dpr, sh * dpr);
        }
        ctx!.restore();
        // Achromatic split: salinan ring putih dan abu bergeser berlawanan.
        for (const [off, shade, a] of [[-5, 255, 0.5], [5, 140, 0.45]] as const) {
          ctx!.strokeStyle = `rgba(${shade},${shade},${shade},${(a * gp).toFixed(3)})`;
          ctx!.lineWidth = 1.6;
          ctx!.beginPath();
          ctx!.arc(cx + off * gp, cy, horizonR * 1.015, 0, Math.PI * 2);
          ctx!.stroke();
        }
        // Scanline tear terang sesaat.
        const tearY = cy + (Math.random() - 0.5) * h * 0.7;
        ctx!.fillStyle = `rgba(255,255,255,${(0.16 * gp).toFixed(3)})`;
        ctx!.fillRect(0, tearY, w, 1.5);
        ctx!.fillStyle = `rgba(255,255,255,${(0.05 * gp).toFixed(3)})`;
        for (let y = Math.random() * 8; y < h; y += 8) ctx!.fillRect(0, y, w, 1);
        // Noise static.
        const dots = Math.floor(120 * gp);
        for (let i = 0; i < dots; i++) {
          const shade = Math.random() > 0.5 ? 255 : 90;
          ctx!.fillStyle = `rgba(${shade},${shade},${shade},${(Math.random() * 0.35 * gp).toFixed(3)})`;
          ctx!.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
        }
      } else {
        glitchPower = 0;
      }

      raf = requestAnimationFrame(draw);
    }

    function onVisibility() {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    }

    resize();
    draw(performance.now());
    let resizeTimer = 0;
    const onResize = () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(resize, 180); };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    {
      window.addEventListener("pointermove", onPointer, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize); window.clearTimeout(resizeTimer);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [isChat, isStory]);

  return (
    <div className="au-ambient" aria-hidden="true">
      <canvas ref={canvasRef} className="au-stars" />
      <div className="au-fallback-ring" />
      <div className="au-fallback-pulse" />
      <div className="au-horizon" />
      <div className="au-grid-floor" />
      <div className="au-vignette" />
    </div>
  );
}

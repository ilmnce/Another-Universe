"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Panel tilt 3D mengikuti pointer: rotateX/rotateY + specular highlight
 * yang bergerak. Isi bisa diangkat pakai class au-lift-* (translateZ).
 */
export function TiltCard({
  children,
  className = "",
  max = 7,
  style,
}: {
  children: ReactNode;
  className?: string;
  max?: number;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef(0);
  const pendingRef = useRef<{ x: number; y: number } | null>(null);

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    // Sentuh tidak ikut tilt supaya scroll tetap mulus, sentuhan
    // hanya memberi highlight sesaat lewat onPointerDown.
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    pendingRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = ref.current;
      const pending = pendingRef.current;
      if (!el || !pending) return;
      const rect = el.getBoundingClientRect();
      const px = (pending.x - rect.left) / rect.width;
      const py = (pending.y - rect.top) / rect.height;
    el.style.setProperty("--ry", `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${((0.5 - py) * 2 * max).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      el.style.setProperty("--spec", "1");
    });
  }

  function onDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    el.style.setProperty("--spec", "1");
  }

  function onLeave() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    pendingRef.current = null;
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--spec", "0");
  }

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerDown={onDown}
      onPointerUp={onLeave}
      onPointerCancel={onLeave}
      onPointerLeave={onLeave}
      className={`au-tilt ${className}`}
      style={style}
    >
      <div className="au-spec" aria-hidden="true" />
      {children}
    </div>
  );
}

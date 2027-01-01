"use client";

import { useEffect, useRef } from "react";

/**
 * Shader WebGL ringan khusus kartu profil Lily.
 * Asap merah berdistorsi seperti cairan mengikuti pointer, glow
 * berdenyut, grain dan vignette hidup, glitch sesaat. Lapisan ini
 * hanya cahaya di atas kartu (blend screen, alpha rendah), teks
 * tetap terbaca. Berhenti saat tab tersembunyi atau kartu di luar
 * layar, resolusi dan fps dibatasi, mobile lebih rendah, reduced
 * motion hanya memperlambat. Bila WebGL tidak tersedia, komponen
 * tidak menggambar apa apa dan glow CSS tetap bekerja.
 */
const VERT = `
attribute vec2 p;
varying vec2 vUv;
void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uPointer;
uniform float uGlow;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.55;
  for (int i = 0; i < 4; i++){ v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}

void main(){
  vec2 uv = vUv;
  vec2 asp = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 c = (uv - 0.5) * asp;
  vec2 ptr = (uPointer - 0.5) * asp;
  float t = uTime;

  // Distorsi cairan: domain asap digeser noise yang mengalir,
  // lebih kuat di dekat pointer.
  float pd = length(c - ptr);
  float pull = exp(-pd * pd * 3.2);
  vec2 warp = vec2(
    fbm(c * 2.6 + vec2(0.0, -t * 0.05)),
    fbm(c * 2.6 + vec2(5.2, -t * 0.04))
  ) - 0.5;
  vec2 q = c + warp * (0.22 + pull * 0.35) + (ptr - c) * pull * 0.06;

  float smoke = fbm(q * 3.1 + vec2(0.0, -t * 0.07));
  smoke = smoothstep(0.42, 0.95, smoke);

  // Glow bloodmoon kanan atas dan denyut dari bawah kartu.
  float moon = exp(-pow(length(c - vec2(0.52 * asp.x, 0.34)), 2.0) * 2.6);
  float floorGlow = exp(-pow(length(c - vec2(0.0, -0.62)), 2.0) * 2.2);
  float pulse = 0.82 + 0.18 * sin(t * 1.35);

  vec3 col = vec3(0.0);
  col += vec3(0.45, 0.02, 0.03) * smoke * 0.55;
  col += vec3(0.62, 0.04, 0.05) * moon * pulse * uGlow;
  col += vec3(0.4, 0.015, 0.025) * floorGlow * pulse * uGlow;
  col += vec3(0.5, 0.03, 0.04) * pull * 0.35;

  // Glitch sesaat: pita horizontal bergeser dan memerah.
  float band = step(0.985, hash(vec2(floor(uv.y * 42.0), floor(t * 1.6))));
  col += vec3(0.55, 0.02, 0.03) * band * (0.35 + 0.65 * hash(vec2(floor(t * 1.6), 3.7)));

  // Grain hidup dan vignette.
  float grain = hash(uv * uRes * 0.35 + fract(t) * 71.0) - 0.5;
  col += grain * 0.028;
  float vig = smoothstep(1.25, 0.35, length(c));
  col *= 0.55 + 0.45 * vig;

  float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.15, 0.0, 0.85);
  gl_FragColor = vec4(col, alpha);
}
`;

export function LilyShader() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    }) as WebGLRenderingContext | null;
    if (!gl) return; // cadangan CSS glow tetap jalan

    function shader(type: number, src: string) {
      const s = gl!.createShader(type);
      if (!s) return null;
      gl!.shaderSource(s, src);
      gl!.compileShader(s);
      return gl!.getShaderParameter(s, gl!.COMPILE_STATUS) ? s : null;
    }
    const vs = shader(gl.VERTEX_SHADER, VERT);
    const fs = shader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uPointer = gl.getUniformLocation(prog, "uPointer");
    const uGlow = gl.getUniformLocation(prog, "uGlow");

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const dprCap = coarse ? 0.75 : 1.25;
    const speed = reduced ? 0.35 : 1;
    let px = 0.72;
    let py = 0.72;
    let tx = px;
    let ty = py;
    let raf = 0;
    let running = false;
    let visible = !document.hidden;
    let onScreen = true;
    let last = 0;
    const start = performance.now();

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      const w = Math.max(2, Math.floor(canvas!.clientWidth * dpr));
      const h = Math.max(2, Math.floor(canvas!.clientHeight * dpr));
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w;
        canvas!.height = h;
        gl!.viewport(0, 0, w, h);
      }
    }

    function frame(now: number) {
      raf = 0;
      if (!visible || !onScreen) {
        running = false;
        return;
      }
      // Batas 30fps, cukup untuk asap dan glow.
      if (now - last < 33) {
        raf = requestAnimationFrame(frame);
        return;
      }
      last = now;
      resize();
      px += (tx - px) * 0.06;
      py += (ty - py) * 0.06;
      gl!.uniform1f(uTime, ((now - start) / 1000) * speed);
      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.uniform2f(uPointer, px, py);
      gl!.uniform1f(uGlow, reduced ? 0.7 : 1);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (!running && visible && onScreen) {
        running = true;
        raf = requestAnimationFrame(frame);
      }
    }
    function onVis() {
      visible = !document.hidden;
      if (visible) kick();
    }
    function onPointer(e: PointerEvent) {
      tx = e.clientX / Math.max(window.innerWidth, 1);
      ty = 1 - e.clientY / Math.max(window.innerHeight, 1);
    }
    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries.some((en) => en.isIntersecting);
        if (onScreen) kick();
      },
      { rootMargin: "60px" }
    );
    io.observe(canvas);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("resize", resize);
    resize();
    kick();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", resize);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return <canvas ref={ref} className="au-lily-shader" aria-hidden="true" />;
}

export default LilyShader;

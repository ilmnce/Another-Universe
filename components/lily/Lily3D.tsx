"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Animasi 3D sungguhan untuk kartu profil Lily, WebGL raymarching SDF.
 *
 * Satu adegan 3D saja, bukan tumpukan aset datar: bingkai tunggal yang
 * sejajar kartu HTML, bloodmoon berupa bola berbayang di belakang kanan,
 * genangan darah di tepi atas bingkai, dan droplet ellipsoid 3D yang
 * tumbuh dari tepi atas, meregang dengan leher, lepas, lalu jatuh dan
 * memudar. Teks, avatar, dan tombol tetap HTML di atas kanvas.
 *
 * Ringan: resolusi dibatasi, kualitas turun otomatis bila frame lambat,
 * berhenti saat tab sembunyi atau kartu di luar layar. Bila WebGL tidak
 * tersedia, tampil cadangan statis gelap. Reduced motion memperlambat.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform vec4 uCard;      // x, y (dari bawah), lebar, tinggi dalam piksel layar
uniform float uQuality;  // 0 rendah, 1 tinggi
uniform float uFade;     // 0..1 masuk halus

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float sdSphere(vec3 p, float r) { return length(p) - r; }
float sdEllipsoid(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 0.0001);
}
float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Satu droplet: tumbuh, meregang, lepas, jatuh, memudar. Siklus mulus
// karena opacity nol di kedua ujung dan fase tiap droplet berbeda.
vec4 droplet(vec3 p, float x, float topY, float seed, float t) {
  float cycle = 7.0 + seed * 5.0;
  float ph = fract(t / cycle + seed * 7.31);
  float grow = smoothstep(0.0, 0.34, ph);
  float stretch = smoothstep(0.3, 0.52, ph);
  float fall = smoothstep(0.52, 0.86, ph);
  float fade = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.8, 0.95, ph));
  float r = (0.012 + seed * 0.010) * (0.35 + 0.65 * grow);
  float neckLen = stretch * 0.10 * (1.0 - fall);
  float fallDist = fall * fall * 0.85;
  float cy = topY - r * 0.4 - neckLen - fallDist;
  vec3 c = vec3(x, cy, 0.06);
  vec3 radii = vec3(r, r * (1.15 + stretch * 0.9 - fall * 0.35), r);
  float d = sdEllipsoid(p - c, radii);
  // Leher menyambung droplet ke genangan selama belum lepas.
  float neck = sdCapsule(p, vec3(x, topY + 0.01, 0.06), vec3(x, cy + radii.y * 0.55, 0.06),
                         r * 0.34 * (1.0 - stretch * 0.55));
  if (fall < 0.02) d = smin(d, neck, 0.02);
  return vec4(d, fade, ph, seed);
}

vec4 mapScene(vec3 p, vec2 cardC, vec2 cardHalf, float t, out float mat) {
  mat = 0.0;
  float best = 1e5;
  float alpha = 1.0;

  // Bloodmoon: bola 3D di belakang kanan kartu.
  vec3 moonC = vec3(cardC.x + cardHalf.x + 0.34, cardC.y + cardHalf.y * 0.42, -0.85);
  float moonR = 0.34 + 0.012 * sin(t * 0.55);
  float dMoon = sdSphere(p - moonC, moonR);
  if (dMoon < best) { best = dMoon; mat = 1.0; }

  // Bingkai tunggal: garis rounded box tepat di tepi kartu, sedikit
  // di depan bidang kartu supaya terasa berdimensi.
  vec2 fp = p.xy - cardC;
  float frameLine = abs(sdRoundBox(fp, cardHalf, 0.045)) - 0.006;
  float dFrame = length(vec2(frameLine, p.z - 0.05)) - 0.004;
  if (dFrame < best) { best = dFrame; mat = 2.0; }

  // Genangan darah di tepi atas bingkai: kapsul horizontal bergelombang.
  float topY = cardC.y + cardHalf.y;
  float wave = 0.006 * sin(p.x * 34.0 + t * 0.7) + 0.004 * sin(p.x * 71.0 - t * 0.45);
  float dPool = sdCapsule(p, vec3(cardC.x - cardHalf.x + 0.03, topY + wave, 0.06),
                             vec3(cardC.x + cardHalf.x - 0.03, topY - wave, 0.06), 0.016);
  if (dPool < best) { best = dPool; mat = 3.0; }

  // Droplet dari tepi atas, posisi menyebar tidak seragam.
  float xs[7];
  xs[0] = -0.82; xs[1] = -0.55; xs[2] = -0.28; xs[3] = 0.02;
  xs[4] = 0.3; xs[5] = 0.58; xs[6] = 0.84;
  for (int i = 0; i < 7; i++) {
    float seed = float(i) / 7.0 + 0.07;
    float x = cardC.x + xs[i] * cardHalf.x;
    vec4 dr = droplet(p, x, topY, seed, t);
    if (dr.x < best) { best = dr.x; mat = 3.0; alpha = dr.y; }
  }
  return vec4(best, alpha, 0.0, 0.0);
}

vec3 calcNormal(vec3 p, vec2 cardC, vec2 cardHalf, float t) {
  float m;
  vec2 e = vec2(0.0016, 0.0);
  float d = mapScene(p, cardC, cardHalf, t, m).x;
  return normalize(vec3(
    mapScene(p + e.xyy, cardC, cardHalf, t, m).x - d,
    mapScene(p + e.yxy, cardC, cardHalf, t, m).x - d,
    mapScene(p + e.yyx, cardC, cardHalf, t, m).x - d));
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / min(uRes.x, uRes.y);
  float aspect = uRes.x / uRes.y;
  // Kartu dalam koordinat adegan yang sama dengan uv.
  vec2 cardMin = (uCard.xy * 2.0 - uRes) / min(uRes.x, uRes.y);
  vec2 cardSize = uCard.zw * 2.0 / min(uRes.x, uRes.y);
  vec2 cardC = cardMin + cardSize * 0.5;
  vec2 cardHalf = cardSize * 0.5;

  float t = uTime;
  vec3 ro = vec3(uPointer.x * 0.06, uPointer.y * 0.04, 2.6);
  vec3 rd = normalize(vec3(uv - uPointer * 0.03, -2.6));

  // Latar gelap bergradasi, tengah lebih gelap supaya kartu menonjol.
  float vig = smoothstep(1.55, 0.25, length(uv * vec2(0.72, 1.0)));
  vec3 col = mix(vec3(0.012, 0.004, 0.006), vec3(0.075, 0.008, 0.012), vig);
  float mist = noise(uv * 2.6 + vec2(t * 0.03, -t * 0.018));
  col += vec3(0.10, 0.008, 0.012) * mist * smoothstep(0.55, -0.9, uv.y) * 0.55;
  // Halo bloodmoon di belakang.
  vec2 moonUv = vec2(cardC.x + cardHalf.x + 0.34, cardC.y + cardHalf.y * 0.42);
  float halo = exp(-length(uv - moonUv) * 2.1);
  col += vec3(0.34, 0.02, 0.03) * halo * (0.75 + 0.25 * sin(t * 0.55));

  float dist = 0.0;
  float mat = 0.0;
  float alpha = 1.0;
  bool hit = false;
  int steps = uQuality > 0.5 ? 72 : 44;
  for (int i = 0; i < 80; i++) {
    if (i >= steps) break;
    vec3 p = ro + rd * dist;
    float m;
    vec4 s = mapScene(p, cardC, cardHalf, t, m);
    if (s.x < 0.0012) { hit = true; mat = m; alpha = s.y; break; }
    dist += max(s.x * 0.82, 0.004);
    if (dist > 6.0) break;
  }

  if (hit) {
    vec3 p = ro + rd * dist;
    vec3 n = calcNormal(p, cardC, cardHalf, t);
    vec3 lightDir = normalize(vec3(-0.45, 0.75, 0.85));
    float diff = clamp(dot(n, lightDir), 0.0, 1.0);
    vec3 viewDir = normalize(ro - p);
    float fres = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 3.0);
    vec3 halfV = normalize(lightDir + viewDir);
    float spec = pow(clamp(dot(n, halfV), 0.0, 1.0), 42.0);

    vec3 base;
    if (mat < 1.5) {
      // Bloodmoon: kawah dari noise, tepi gelap, glow merah dalam.
      float craters = noise(p.xy * 9.0 + p.z * 4.0) * 0.5 + noise(p.xy * 23.0) * 0.5;
      base = mix(vec3(0.16, 0.008, 0.012), vec3(0.42, 0.03, 0.04), craters);
      base *= 0.35 + 0.85 * diff;
      base += vec3(0.5, 0.03, 0.04) * fres * 0.55;
    } else if (mat < 2.5) {
      // Bingkai: logam gelap kemerahan, sorot tipis mengikuti cahaya.
      base = vec3(0.10, 0.02, 0.025) * (0.4 + 0.9 * diff);
      base += vec3(0.65, 0.08, 0.10) * spec * 0.8;
      base += vec3(0.4, 0.03, 0.04) * fres * 0.5;
    } else {
      // Darah: merah gelap kental, highlight basah, glow tepi.
      base = mix(vec3(0.10, 0.004, 0.008), vec3(0.38, 0.02, 0.03), diff);
      base += vec3(0.9, 0.25, 0.28) * spec * 0.85;
      base += vec3(0.55, 0.04, 0.05) * fres * 0.6;
    }
    float fog = exp(-max(dist - 2.4, 0.0) * 0.35);
    col = mix(col, base, clamp(alpha, 0.0, 1.0) * fog);
  }

  // Grain halus dan vignette akhir.
  col += (hash(gl_FragCoord.xy + fract(t) * 17.0) - 0.5) * 0.012;
  col *= 0.55 + 0.45 * vig;
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;

export function Lily3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    }) as WebGLRenderingContext | null;
    if (!gl) {
      setFailed(true);
      return;
    }

    function shader(type: number, src: string) {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, src);
      gl!.compileShader(s);
      return s;
    }
    const program = gl.createProgram()!;
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFailed(true);
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const uRes = u("uRes");
    const uTime = u("uTime");
    const uPointer = u("uPointer");
    const uCard = u("uCard");
    const uQuality = u("uQuality");
    const uFade = u("uFade");

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    let scale = coarse ? 0.55 : 0.8;
    let quality = coarse ? 0 : 1;
    let raf = 0;
    let running = true;
    let visible = !document.hidden;
    let onScreen = true;
    const start = performance.now();
    let lastFrame = start;
    let slowFrames = 0;
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas!.width = Math.max(2, Math.floor(window.innerWidth * dpr * scale));
      canvas!.height = Math.max(2, Math.floor(window.innerHeight * dpr * scale));
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
    }
    resize();
    window.addEventListener("resize", resize);

    function onPointer(e: PointerEvent) {
      targetX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      targetY = -((e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2);
    }
    window.addEventListener("pointermove", onPointer, { passive: true });

    function onVisibility() {
      visible = !document.hidden;
      if (visible && running && !raf) raf = requestAnimationFrame(frame);
    }
    document.addEventListener("visibilitychange", onVisibility);

    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries.some((entry) => entry.isIntersecting);
        if (onScreen && running && !raf) raf = requestAnimationFrame(frame);
      },
      { rootMargin: "60px" }
    );
    io.observe(canvas);

    function frame(now: number) {
      raf = 0;
      if (!running || !visible || !onScreen) return;
      const dt = now - lastFrame;
      lastFrame = now;
      // Kualitas turun otomatis bila frame berat, naik tidak dipaksa.
      if (dt > 34 && now - start > 1200) {
        slowFrames += 1;
        if (slowFrames > 24) {
          slowFrames = 0;
          if (quality > 0) quality = 0;
          else if (scale > 0.34) {
            scale = Math.max(0.34, scale * 0.78);
            resize();
          }
        }
      } else if (slowFrames > 0) {
        slowFrames -= 1;
      }

      pointerX += (targetX - pointerX) * 0.045;
      pointerY += (targetY - pointerY) * 0.045;

      const card = document.querySelector(".au-lily-profile-card");
      const rect = card?.getBoundingClientRect();
      const sx = canvas!.width / Math.max(window.innerWidth, 1);
      const sy = canvas!.height / Math.max(window.innerHeight, 1);
      const cardX = rect ? rect.left * sx : canvas!.width * 0.22;
      const cardY = rect
        ? canvas!.height - rect.bottom * sy
        : canvas!.height * 0.18;
      const cardW = rect ? rect.width * sx : canvas!.width * 0.56;
      const cardH = rect ? rect.height * sy : canvas!.height * 0.64;

      const elapsed = (now - start) / 1000;
      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.uniform1f(uTime, elapsed * (reduced ? 0.32 : 1));
      gl!.uniform2f(uPointer, pointerX * (reduced ? 0.35 : 1), pointerY * (reduced ? 0.35 : 1));
      gl!.uniform4f(uCard, cardX, cardY, cardW, cardH);
      gl!.uniform1f(uQuality, quality);
      gl!.uniform1f(uFade, Math.min(1, elapsed / 0.9));
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      io.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  if (failed) {
    return <div className="au-lily-3d-fallback" aria-hidden="true" />;
  }
  return (
    <canvas
      ref={canvasRef}
      className="au-lily-3d"
      aria-hidden="true"
      data-lily-3d="webgl-sdf"
    />
  );
}

export default Lily3D;

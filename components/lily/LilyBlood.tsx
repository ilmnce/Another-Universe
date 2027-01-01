import type { CSSProperties } from "react";

/**
 * Darah hidup di kartu profil Lily Experimental.
 *
 * Geraknya meniru cairan kental, bukan garis yang ditarik:
 * 1. Manik darah terbentuk pelan di bibir genangan, membesar dan
 *    bergoyang kecil karena tegangan permukaan.
 * 2. Kepala tetesan merayap turun, cepat di awal lalu melambat,
 *    meninggalkan jejak tipis yang makin sempit di belakangnya.
 * 3. Leher tetesan menipis, lalu putus. Kepala jatuh berakselerasi
 *    sambil memanjang, jejaknya tertarik balik ke atas dan memudar.
 * Sebagian tetesan tidak pernah jatuh, cuma merayap lalu surut.
 * Jeda dan durasi tiap tetesan tidak seragam, dan delay negatif
 * membuat semuanya sudah berada di tengah siklus saat kartu dibuka.
 */
type Drip = {
  x: number;
  w: number;
  len: number;
  dur: number;
  delay: number;
  drop: boolean;
};

const DRIPS: Drip[] = [
  { x: 26, w: 6.5, len: 168, dur: 8.9, delay: -4.2, drop: true },
  { x: 58, w: 3.5, len: 96, dur: 7.1, delay: -8.1, drop: false },
  { x: 96, w: 8.5, len: 232, dur: 10.6, delay: -2.6, drop: true },
  { x: 138, w: 4.5, len: 128, dur: 7.7, delay: -9.4, drop: true },
  { x: 176, w: 3, len: 78, dur: 6.2, delay: -3.3, drop: false },
  { x: 214, w: 7.5, len: 198, dur: 9.7, delay: -11.2, drop: true },
  { x: 252, w: 4, len: 112, dur: 6.8, delay: -6.7, drop: false },
  { x: 288, w: 9, len: 244, dur: 11.4, delay: -7.9, drop: true },
  { x: 330, w: 5.5, len: 152, dur: 8.2, delay: -1.4, drop: true },
  { x: 368, w: 3.5, len: 88, dur: 5.9, delay: -5.5, drop: false },
  { x: 402, w: 7, len: 184, dur: 9.9, delay: -12.8, drop: true },
];

/** Jejak tipis di belakang kepala tetesan, menyempit ke bawah. */
function trailPath(d: Drip): string {
  const half = d.w / 2;
  const l = d.len;
  const x = d.x;
  return [
    `M ${x - half} 2`,
    `C ${x - half * 0.92} ${l * 0.3}, ${x - half * 0.62} ${l * 0.62}, ${x - half * 0.4} ${l * 0.9}`,
    `C ${x - half * 0.3} ${l * 0.99}, ${x + half * 0.3} ${l * 0.99}, ${x + half * 0.4} ${l * 0.9}`,
    `C ${x + half * 0.62} ${l * 0.62}, ${x + half * 0.92} ${l * 0.3}, ${x + half} 2`,
    "Z",
  ].join(" ");
}

/** Kepala tetesan: bulat berat di bawah, leher runcing di atas. */
function headPath(d: Drip): string {
  const r = d.w * 0.78 + 1.7;
  const x = d.x;
  return [
    `M ${x} ${-r * 1.9}`,
    `C ${x - r * 0.34} ${-r * 0.95}, ${x - r} ${-r * 0.42}, ${x - r} ${r * 0.16}`,
    `A ${r} ${r * 1.06} 0 0 0 ${x + r} ${r * 0.16}`,
    `C ${x + r} ${-r * 0.42}, ${x + r * 0.34} ${-r * 0.95}, ${x} ${-r * 1.9}`,
    "Z",
  ].join(" ");
}

const BLOOD_CSS = `
.lb2-svg{width:100%;height:100%;position:absolute;inset:0;overflow:visible}
.lb2-pool{transform-box:fill-box;transform-origin:50% 0;animation:lb2-pool 5.8s ease-in-out infinite}
.lb2-trail{transform-box:fill-box;transform-origin:50% 0;opacity:0;will-change:transform,opacity}
.lb2-head{transform-box:fill-box;transform-origin:50% 0;opacity:0;will-change:transform,opacity}
.lb2-drop .lb2-trail{animation:lb2-trail-drop var(--dur) linear infinite;animation-delay:var(--delay)}
.lb2-drop .lb2-head{animation:lb2-head-drop var(--dur) linear infinite;animation-delay:var(--delay)}
.lb2-creep .lb2-trail{animation:lb2-trail-creep var(--dur) linear infinite;animation-delay:var(--delay)}
.lb2-creep .lb2-head{animation:lb2-head-creep var(--dur) linear infinite;animation-delay:var(--delay)}
@keyframes lb2-pool{0%,100%{transform:scaleY(1)}46%{transform:scaleY(1.05)}58%{transform:scaleY(1.015)}}
@keyframes lb2-trail-drop{
 0%{opacity:0;transform:scaleY(.02)}
 10%{opacity:.5;transform:scaleY(.05)}
 30%{opacity:.72;transform:scaleY(.34);animation-timing-function:cubic-bezier(.3,.6,.4,1)}
 52%{opacity:.8;transform:scaleY(.72);animation-timing-function:cubic-bezier(.4,.5,.5,1)}
 68%{opacity:.85;transform:scaleY(1)}
 74%{opacity:.8;transform:scaleY(1)}
 82%{opacity:.42;transform:scaleY(.58);animation-timing-function:cubic-bezier(.5,0,.7,.4)}
 90%{opacity:.16;transform:scaleY(.3)}
 96%,100%{opacity:0;transform:scaleY(.16)}
}
@keyframes lb2-head-drop{
 0%{opacity:0;transform:translateY(4px) scale(.28,.34)}
 7%{opacity:.92;transform:translateY(6px) scale(.52,.58);animation-timing-function:ease-out}
 16%{transform:translateY(7px) scale(.74,.8)}
 22%{transform:translateY(8px) scale(.7,.86)}
 30%{opacity:1;transform:translateY(calc(var(--len)*.3px)) scale(.86,1.02);animation-timing-function:cubic-bezier(.32,.55,.42,1)}
 52%{transform:translateY(calc(var(--len)*.7px)) scale(.95,1.1);animation-timing-function:cubic-bezier(.42,.5,.5,1)}
 66%{transform:translateY(calc(var(--len)*.97px)) scale(1.02,1.16)}
 71%{transform:translateY(calc(var(--len)*1px)) scale(.9,1.34);animation-timing-function:cubic-bezier(.55,0,.85,.45)}
 76%{opacity:1;transform:translateY(calc(var(--len)*1px + 26px)) scale(.82,1.42);animation-timing-function:cubic-bezier(.6,0,.9,.5)}
 82%{opacity:.96;transform:translateY(calc(var(--len)*1px + 96px)) scale(.76,1.5);animation-timing-function:cubic-bezier(.65,0,.95,.55)}
 87%{opacity:.55;transform:translateY(calc(var(--len)*1px + 196px)) scale(.7,1.54)}
 91%{opacity:0;transform:translateY(calc(var(--len)*1px + 268px)) scale(.66,1.56)}
 100%{opacity:0;transform:translateY(4px) scale(.28,.34)}
}
@keyframes lb2-trail-creep{
 0%{opacity:0;transform:scaleY(.02)}
 12%{opacity:.45;transform:scaleY(.08)}
 38%{opacity:.66;transform:scaleY(.52);animation-timing-function:cubic-bezier(.3,.55,.42,1)}
 62%{opacity:.72;transform:scaleY(.94)}
 76%{opacity:.6;transform:scaleY(.9);animation-timing-function:ease-in-out}
 90%{opacity:.24;transform:scaleY(.44)}
 97%,100%{opacity:0;transform:scaleY(.2)}
}
@keyframes lb2-head-creep{
 0%{opacity:0;transform:translateY(4px) scale(.3,.36)}
 9%{opacity:.9;transform:translateY(6px) scale(.56,.62);animation-timing-function:ease-out}
 20%{transform:translateY(8px) scale(.76,.84)}
 38%{opacity:.98;transform:translateY(calc(var(--len)*.48px)) scale(.9,1.04);animation-timing-function:cubic-bezier(.32,.55,.42,1)}
 62%{transform:translateY(calc(var(--len)*.92px)) scale(.98,1.12)}
 74%{transform:translateY(calc(var(--len)*.9px)) scale(.94,1.06);animation-timing-function:ease-in-out}
 90%{opacity:.5;transform:translateY(calc(var(--len)*.42px)) scale(.72,.88)}
 97%,100%{opacity:0;transform:translateY(5px) scale(.4,.48)}
}
@media (prefers-reduced-motion:reduce){
 .lb2-pool{animation-duration:11s}
 .lb2-drop .lb2-trail,.lb2-drop .lb2-head,.lb2-creep .lb2-trail,.lb2-creep .lb2-head{animation-duration:calc(var(--dur)*1.7)}
}
`;

export function LilyBlood() {
  return (
    <span className="lily-blood" data-blood-version="3" aria-hidden="true">
      <style>{BLOOD_CSS}</style>
      <svg
        className="lb2-svg"
        viewBox="0 0 420 400"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lb2PoolGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2e0000" />
            <stop offset="38%" stopColor="#7d0000" />
            <stop offset="72%" stopColor="#570000" />
            <stop offset="100%" stopColor="#1c0000" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lb2TrailGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#260000" />
            <stop offset="30%" stopColor="#6e0000" />
            <stop offset="52%" stopColor="#a80d0d" />
            <stop offset="72%" stopColor="#7d0000" />
            <stop offset="100%" stopColor="#240000" />
          </linearGradient>
          <radialGradient id="lb2HeadGrad" cx="0.38" cy="0.3" r="0.85">
            <stop offset="0%" stopColor="#e84545" />
            <stop offset="34%" stopColor="#b30f0f" />
            <stop offset="72%" stopColor="#700000" />
            <stop offset="100%" stopColor="#300000" />
          </radialGradient>
          <radialGradient id="lb2Gloss" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="rgba(255,226,226,0.8)" />
            <stop offset="55%" stopColor="rgba(255,160,160,0.16)" />
            <stop offset="100%" stopColor="rgba(255,160,160,0)" />
          </radialGradient>
        </defs>

        <g className="lb2-pool">
          <path
            d="M0,0 H420 V10 C406,24 398,8 386,17 C372,36 358,10 344,19 C330,38 316,9 301,16 C289,30 280,12 267,12 C253,40 240,13 226,22 C212,42 202,10 188,16 C174,32 162,7 148,14 C137,39 124,14 110,20 C98,35 86,9 72,14 C60,42 46,10 32,16 C20,31 10,9 0,15 Z"
            fill="url(#lb2PoolGrad)"
          />
          <path
            d="M2,9 C62,14 112,7 172,10 C232,14 302,5 362,9 C390,11 408,8 418,8"
            fill="none"
            stroke="rgba(255,196,196,0.3)"
            strokeWidth="1"
          />
        </g>

        {DRIPS.map((d, i) => {
          const style = {
            "--dur": `${d.dur}s`,
            "--delay": `${d.delay}s`,
            "--len": d.len,
          } as CSSProperties;
          const r = d.w * 0.78 + 1.7;
          return (
            <g key={i} className={d.drop ? "lb2-drop" : "lb2-creep"} style={style}>
              <path className="lb2-trail" d={trailPath(d)} fill="url(#lb2TrailGrad)" />
              <g className="lb2-head">
                <path d={headPath(d)} fill="url(#lb2HeadGrad)" />
                <ellipse
                  cx={d.x - r * 0.34}
                  cy={-r * 0.18}
                  rx={r * 0.3}
                  ry={r * 0.44}
                  fill="url(#lb2Gloss)"
                />
              </g>
            </g>
          );
        })}
      </svg>
    </span>
  );
}

export default LilyBlood;

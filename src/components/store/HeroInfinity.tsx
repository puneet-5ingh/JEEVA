"use client";

import { useEffect, useRef, useState } from "react";

/*
  The JEEVA infinity, rendered as a real solid in WebGL (ray-marched signed distance field, same method as
  the chrome coin): polished chrome with rounded edges, studio reflections and "JEEVA · JEEVA" engraved on
  its face. It spins clockwise at a gently drifting pace, can be turned by finger or mouse in any direction,
  throws gold and silver stars while it spins, and pauses when off screen. No library.
*/

const SPIN = -0.385; // radians per second: one turn in about 16 s, clockwise
const ROLL = -0.12; // small lean so the symbol stays readable
const SPAN = 0.84; // share of the field the symbol fills
const FIELD = 256;
const RANGE = 0.5;
const UNIT = 2.3; // scene units across the field

// The infinity centre line, designed in a 200×100 box.
const CURVES: [number, number][][] = [
  [[100, 50], [84, 28], [64, 18], [46, 18]], [[46, 18], [26, 18], [14, 33], [14, 50]],
  [[14, 50], [14, 67], [26, 82], [46, 82]], [[46, 82], [64, 82], [84, 72], [100, 50]],
  [[100, 50], [116, 28], [136, 18], [154, 18]], [[154, 18], [174, 18], [186, 33], [186, 50]],
  [[186, 50], [186, 67], [174, 82], [154, 82]], [[154, 82], [136, 82], [116, 72], [100, 50]],
];
const RIBBON = 16.5; // average ribbon width in the 200-unit box
// Like the header mark: the sweep from the lower-left loop, through the crossing, into the upper-right loop is
// the bold front of the ribbon; the other two sweeps are fine. The width swells and thins along the line.
const THICK = RIBBON * 1.3;
const THIN = RIBBON * 0.68;
/** Ribbon width at a point, u = 0..1 around the line (0 = the crossing, heading into the upper-left loop). */
function ribbonAt(u: number) {
  const f = 0.5 - 0.5 * Math.cos(2 * Math.PI * u); // 0 on the fine sweeps, 1 on the bold one
  const k = Math.min(1, Math.max(0, (f - 0.5) * 2.2 + 0.5));
  const e = k * k * (3 - 2 * k);
  return THIN + (THICK - THIN) * e;
}

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uField; uniform vec2 uRes; uniform mat3 uRot;
out vec4 color;
const float CORE = 0.03;   // how far inside the outline the flat face starts
const float TUBE = 0.08;   // radius of the rounded edge
const float ENGRAVE = 0.025;
const float FLAT = 1.05;   // depth scale: keeps the front-to-back thickness as it was
float field(vec2 p, int ch){
  vec2 uv = p / ${UNIT.toFixed(1)} + 0.5;
  vec2 c = clamp(uv, 0.004, 0.996);
  vec4 t = texture(uField, c);
  return (ch == 0 ? t.r : t.g) + length(uv - c) * ${UNIT.toFixed(1)};
}
float bold(vec2 p){ return texture(uField, clamp(p / ${UNIT.toFixed(1)} + 0.5, 0.004, 0.996)).b; }
float map(vec3 p){
  // The bold sweep is deeper (raised), the fine sweeps flatter.
  float tube = TUBE * mix(0.7, 1.4, bold(p.xy));
  float z = p.z / FLAT;
  float d = field(p.xy, 0) + CORE;
  float s = d <= 0. ? (abs(z) - tube) * 0.8 : (length(vec2(d, z)) - tube) * 0.8;
  // Engraving: inside the letters, take a thin layer off both faces.
  // The back face gets the words mirrored, so they read the right way round from behind too.
  float cut = max(field(vec2(p.z < 0. ? -p.x : p.x, p.y), 1), (tube - ENGRAVE) - abs(z));
  return max(s, -cut * 0.8) * FLAT;
}
vec3 normal(vec3 p){
  vec2 e = vec2(0.006, -0.006);
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}
float box(float x, float a, float b, float s){ return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
vec3 studio(vec3 d){
  float up = d.y;
  float a = atan(d.x, d.z);
  float v = up > 0. ? mix(0.13, 0.62, pow(up, 0.75)) : mix(0.05, 0.3, pow(-up, 0.8));
  v += 0.95 * box(up, 0.5, 0.88, 0.08);
  v += 1.1 * box(a, 0.5, 0.98, 0.09) * box(up, -0.6, 0.45, 0.16);
  v += 0.75 * box(a, -1.7, -1.15, 0.12) * box(up, -0.7, 0.5, 0.2);
  v += 0.6 * box(a, 2.3, 2.85, 0.12) * box(up, -0.5, 0.6, 0.2);
  v += 0.4 * box(a, -0.42, -0.2, 0.07) * box(up, -0.5, 0.4, 0.15);
  return v * mix(vec3(0.95, 0.98, 1.04), vec3(1.03, 1.0, 0.97), smoothstep(-0.4, 0.8, up));
}
void main(){
  vec2 q = (gl_FragCoord.xy * 2. - uRes) / min(uRes.x, uRes.y);
  vec3 ro = vec3(0., 0., 5.2);
  vec3 rd = normalize(vec3(q * 1.17, -5.2));
  vec3 o = ro * uRot, r = rd * uRot;
  float b = dot(o, r), c = dot(o, o) - 1.4;
  float disc = b * b - c;
  if (disc < 0.) { color = vec4(0.); return; }
  float s = sqrt(disc), t = -b - s, far = -b + s, near = 1e3, close = t;
  float px = 2.34 / min(uRes.x, uRes.y);
  bool hit = false;
  for (int i = 0; i < 96; i++) {
    float d = map(o + r * t);
    if (d < near) { near = d; close = t; }
    if (d < 0.001) { hit = true; break; }
    t += max(d, 0.0012);
    if (t > far) break;
  }
  float alpha = hit ? 1. : clamp(1. - near / px, 0., 1.);
  if (alpha < 0.01) { color = vec4(0.); return; }
  vec3 p = o + r * close;
  vec3 n = normal(p);
  vec3 wn = uRot * n;
  vec3 ref = reflect(rd, wn);
  float fres = pow(1. - clamp(dot(-rd, wn), 0., 1.), 4.);
  vec3 col = studio(ref) * mix(0.86, 1.15, fres);
  // Engraved letters read a little darker, like cut metal.
  float inText = 1. - smoothstep(-0.004, 0.004, field(vec2(p.z < 0. ? -p.x : p.x, p.y), 1));
  float tubeHere = TUBE * mix(0.7, 1.4, bold(p.xy));
  col *= mix(1., 0.62, inText * smoothstep(tubeHere - ENGRAVE - 0.01, tubeHere - ENGRAVE + 0.005, abs(p.z) / FLAT + 0.01));
  col = col / (1. + col * 0.28);
  col = pow(clamp(col, 0., 1.), vec3(0.86));
  color = vec4(col * alpha, alpha);
}`;

/** Points along the centre line with their heading, in canvas pixels. */
function centreLine(size: number) {
  const s = (size * SPAN) / (172 + THICK);
  const pts: { x: number; y: number; a: number; w: number }[] = [];
  for (const c of CURVES) {
    const [p0, p1, p2, p3] = c as [[number, number], [number, number], [number, number], [number, number]];
    for (let i = 0; i < 60; i += 1) {
      const t = i / 60;
      const m = 1 - t;
      const x = m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0];
      const y = m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1];
      const dx = 3 * m * m * (p1[0] - p0[0]) + 6 * m * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
      const dy = 3 * m * m * (p1[1] - p0[1]) + 6 * m * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
      pts.push({ x: (x - 100) * s + size / 2, y: (y - 50) * s + size / 2, a: Math.atan2(dy, dx), w: 0 });
    }
  }
  pts.forEach((p, i) => { p.w = ribbonAt(i / pts.length) * s; });
  return { pts, scale: s };
}

/** One pass of the exact distance transform (Felzenszwalb and Huttenlocher). */
function transform1d(grid: Float64Array, offset: number, stride: number, n: number, f: Float64Array, v: Uint16Array, z: Float64Array) {
  for (let q = 0; q < n; q++) f[q] = grid[offset + q * stride]!;
  v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1, k = 0; q < n; q++) {
    let s: number;
    do { const r = v[k]!; s = (f[q]! - f[r]! + q * q - r * r) / (q - r) / 2; } while (s <= z[k]! && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  for (let q = 0, k = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const r = v[k]!;
    grid[offset + q * stride] = f[r]! + (q - r) * (q - r);
  }
}
function distance(grid: Float64Array, n: number) {
  const f = new Float64Array(n); const v = new Uint16Array(n); const z = new Float64Array(n + 1);
  for (let x = 0; x < n; x++) transform1d(grid, x, n, n, f, v, z);
  for (let y = 0; y < n; y++) transform1d(grid, y * n, 1, n, f, v, z);
}
/** Signed distance (scene units, negative inside) of whatever is drawn, sampled down to FIELD². */
function signedField(draw: (ctx: CanvasRenderingContext2D, size: number) => void, range: number) {
  const big = FIELD * 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = big;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  draw(ctx, big);
  const { data } = ctx.getImageData(0, 0, big, big);
  const outer = new Float64Array(big * big);
  const inner = new Float64Array(big * big);
  for (let i = 0; i < big * big; i++) {
    const a = data[i * 4 + 3]! / 255;
    const d = 0.5 - a;
    outer[i] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.max(0, d) ** 2;
    inner[i] = a >= 1 ? 1e20 : a <= 0 ? 0 : Math.max(0, -d) ** 2;
  }
  distance(outer, big);
  distance(inner, big);
  const unit = UNIT / big;
  const out = new Float32Array(FIELD * FIELD);
  for (let y = 0; y < FIELD; y++) for (let x = 0; x < FIELD; x++) {
    let sum = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const i = (y * 2 + dy) * big + x * 2 + dx;
      sum += Math.sqrt(outer[i]!) - Math.sqrt(inner[i]!);
    }
    out[(FIELD - 1 - y) * FIELD + x] = Math.max(-range, Math.min(range, (sum / 4) * unit));
  }
  return out;
}
function blur(field: Float32Array) {
  const n = FIELD; const out = new Float32Array(field.length);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0; let weight = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const yy = Math.min(n - 1, Math.max(0, y + j)); const xx = Math.min(n - 1, Math.max(0, x + i));
      const w = Math.exp(-(i * i + j * j) / 3);
      sum += field[yy * n + xx]! * w; weight += w;
    }
    out[y * n + x] = sum / weight;
  }
  return out;
}

async function buildFields() {
  try { await document.fonts.load("800 40px Syne"); } catch { /* the font may already be there */ }
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-wordmark-web").trim() || "Syne";
  const shape = blur(blur(signedField((ctx, size) => {
    const { pts } = centreLine(size);
    // Short round-capped pieces, each as wide as the ribbon is there, give one smooth swelling outline.
    ctx.lineCap = "round";
    ctx.strokeStyle = "#000";
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      ctx.lineWidth = (a.w + b.w) / 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }, RANGE)));
  const text = signedField((ctx, size) => {
    const { pts, scale } = centreLine(size);
    const fontAt = (w: number) => `800 ${Math.max(6, Math.round(w * 0.5))}px ${font}, Syne, sans-serif`;
    ctx.font = fontAt(RIBBON * scale);
    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Arc length along the line, then "JEEVA · " repeated evenly all the way round.
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
    const total = lens[lens.length - 1]!;
    const word = "JEEVA · ";
    const one = ctx.measureText(word).width;
    const copies = Math.max(1, Math.floor(total / one));
    const stretch = total / (one * copies);
    let at = 0;
    for (let c = 0; c < copies; c++) for (const ch of word) {
      const w = ctx.measureText(ch).width * stretch;
      const mid = at + w / 2;
      let k = 1;
      while (k < lens.length - 1 && lens[k]! < mid) k++;
      const p = pts[k]!;
      // Letters follow the ribbon: larger on the bold sweep, smaller on the fine ones.
      ctx.save(); ctx.font = fontAt(p.w); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillText(ch, 0, 0); ctx.restore();
      at += w;
    }
  }, 0.2);
  // How bold the ribbon is at each point (0 fine … 1 bold): drives the depth, so the bold sweep stands up
  // proud like the front of the header mark while the fine sweeps sit flatter. Bold pieces are painted last,
  // so at the crossing the front of the ribbon wins.
  const boldness = (() => {
    const big = FIELD;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = big;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const { pts } = centreLine(big);
    const pieces = pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length]!, k: ((a.w + pts[(i + 1) % pts.length]!.w) / 2 / centreLine(big).scale - THIN) / (THICK - THIN) }));
    pieces.sort((x, y) => x.k - y.k);
    ctx.lineCap = "round";
    for (const piece of pieces) {
      const v = Math.round(Math.min(1, Math.max(0, piece.k)) * 255);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = (piece.a.w + piece.b.w) / 2 + 10;
      ctx.beginPath(); ctx.moveTo(piece.a.x, piece.a.y); ctx.lineTo(piece.b.x, piece.b.y); ctx.stroke();
    }
    const { data } = ctx.getImageData(0, 0, big, big);
    const out = new Float32Array(big * big);
    for (let y = 0; y < big; y++) for (let x = 0; x < big; x++) out[(big - 1 - y) * big + x] = data[(y * big + x) * 4]! / 255;
    return blur(blur(out));
  })();
  const both = new Float32Array(FIELD * FIELD * 4);
  for (let i = 0; i < FIELD * FIELD; i++) { both[i * 4] = shape[i]!; both[i * 4 + 1] = text[i]!; both[i * 4 + 2] = boldness[i]!; both[i * 4 + 3] = 0; }
  return both;
}

export default function HeroInfinity({ dark }: { dark: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = holder.current;
    const wrap = host.current;
    if (!el || !wrap) return;
    const canvas = document.createElement("canvas");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) { setFailed(true); return; }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let alive = true;
    let frame = 0;
    let seen = false;
    let uRes: WebGLUniformLocation | null = null;
    let uRot: WebGLUniformLocation | null = null;
    let ready = false;
    const phases = Array.from({ length: 6 }, () => Math.random() * Math.PI * 2);
    const st = { yaw: -0.5, tilt: 0.12, roll: ROLL, speed: SPIN, time: 0, held: false, moved: 0, starBudget: 0, lastX: 0, lastY: 0, lastT: 0 };
    // The star layer's box, read once per frame at most (reading it per star forced extra layouts).
    let skyBox: DOMRect | null = null;
    // Trackball: the customer's turn as a quaternion [w, x, y, z] plus its spin (radians/second around an axis).
    const hand = { q: [1, 0, 0, 0] as [number, number, number, number], spin: [0, 0, 0] as [number, number, number] };
    const turnBy = (ax: number, ay: number, az: number, angle: number) => {
      const len = Math.hypot(ax, ay, az);
      if (len < 1e-9 || Math.abs(angle) < 1e-9) return;
      const h = angle / 2; const sn = Math.sin(h) / len;
      const [bw, bx, by, bz] = [Math.cos(h), ax * sn, ay * sn, az * sn];
      const [w, x, y, z] = hand.q;
      const q: [number, number, number, number] = [bw * w - bx * x - by * y - bz * z, bw * x + bx * w + by * z - bz * y, bw * y - bx * z + by * w + bz * x, bw * z + bx * y - by * x + bz * w];
      const n = Math.hypot(...q); hand.q = [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
    };
    let starsQueued = false;
    const idle = (fn: () => void) => {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 120 });
      else window.setTimeout(fn, 0);
    };

    const sparkle = (clientX: number, clientY: number, count: number, force: number) => {
      const skyEl = sky.current;
      if (!skyEl || still.matches) return;
      const box = skyBox ?? skyEl.getBoundingClientRect();
      for (let i = 0; i < count; i++) {
        const star = document.createElement("span");
        const glitter = Math.random() < 0.45;
        const size = glitter ? 2.5 + Math.random() * 3.5 : 7 + Math.random() * 13;
        const a = Math.random() * Math.PI * 2;
        const dist = (glitter ? 180 + Math.random() * 280 : 130 + Math.random() * 230) * force;
        star.className = glitter ? "jeeva-star jeeva-glitter" : "jeeva-star";
        star.style.color = Math.random() < 0.5 ? "#F3D27A" : "#FFFFFF";
        star.style.left = `${clientX - box.left}px`;
        star.style.top = `${clientY - box.top}px`;
        star.style.setProperty("--s", `${size}px`);
        star.style.setProperty("--tx", `${Math.cos(a) * dist}px`);
        star.style.setProperty("--ty", `${Math.sin(a) * dist}px`);
        star.style.setProperty("--r", `${(Math.random() - 0.5) * 220}deg`);
        star.style.setProperty("--d", `${1800 + Math.random() * 1400}ms`);
        star.innerHTML = glitter ? "<i></i>" : '<svg viewBox="0 0 24 24"><path d="M12 0C12.8 7.6 16.4 11.2 24 12C16.4 12.8 12.8 16.4 12 24C11.2 16.4 7.6 12.8 0 12C7.6 11.2 11.2 7.6 12 0Z" fill="currentColor"/></svg>';
        star.addEventListener("animationend", () => star.remove(), { once: true });
        skyEl.appendChild(star);
      }
    };

    const draw = () => {
      if (!ready) return;
      const { yaw, tilt, roll } = st;
      const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt), Math.cos(roll), Math.sin(roll)];
      const turn = (x: number, y: number, z: number) => [cz * x - sz * y, sz * x + cz * y, z];
      const base = [...turn(cy, sx * sy, -cx * sy), ...turn(0, cx, sx), ...turn(sy, -sx * cy, cx * cy)]; // columns
      // The customer's own turn (any direction) is applied on screen, on top of the automatic motion.
      const [w, x, y, z] = hand.q;
      const u = [
        1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y),
        2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x),
        2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y),
      ]; // columns
      const m: number[] = [];
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m.push(u[r]! * base[c * 3]! + u[3 + r]! * base[c * 3 + 1]! + u[6 + r]! * base[c * 3 + 2]!);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniformMatrix3fv(uRot, false, m);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const resize = () => {
      // Sharp but light: up to 2x pixels (3x cost a lot of GPU time per frame and caused dropped frames).
      const size = Math.max(1, Math.round(Math.min(el.clientWidth * Math.min(2, Math.max(1.5, window.devicePixelRatio)), 520)));
      if (canvas.width === size) return;
      canvas.width = canvas.height = size;
      draw();
    };

    const step = (now: number, before: { t: number }) => {
      const dt = Math.min(0.05, (now - before.t) / 1000);
      before.t = now;
      st.time += dt * 0.7;
      const wave = (size: number, pace: number, i: number) => size * Math.sin(st.time * pace + phases[i]!);
      const goalTilt = wave(0.374, 0.37, 0) + wave(0.218, 0.61, 1);
      const goalRoll = ROLL + wave(0.08, 0.29, 2) + wave(0.05, 0.47, 3);
      // Same motion as the WISHI coin: one steady clockwise pace; after a spin it eases back to that pace,
      // and the lean drifts on slow overlapping waves so it never repeats and never jerks.
      const goalSpeed = SPIN;
      if (!st.held) {
        // After a flick it keeps turning that way, slowing down, then settles back upright into its own spin.
        const [ax, ay, az] = hand.spin;
        const rate = Math.hypot(ax, ay, az);
        if (rate > 1e-4) turnBy(ax, ay, az, rate * dt);
        const fade = Math.exp(-dt * 1.6);
        hand.spin = [ax * fade, ay * fade, az * fade];
        if (rate < 1.2) {
          const k = 1 - Math.exp(-dt * 0.9);
          const [w, x, y, z] = hand.q;
          const sgn = w < 0 ? -1 : 1;
          const q: [number, number, number, number] = [w + (sgn - w) * k, x * (1 - k), y * (1 - k), z * (1 - k)];
          const n = Math.hypot(...q); hand.q = [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
        }
        st.speed += (goalSpeed - st.speed) * Math.min(1, dt * 1.2);
        st.yaw += st.speed * dt;
        st.tilt += (goalTilt - st.tilt) * Math.min(1, dt);
        st.roll += (goalRoll - st.roll) * Math.min(1, dt);
      }
      // Stars: a few while it turns on its own, more the faster it is spun.
      const excess = Math.hypot(...hand.spin) * 57.3;
      st.starBudget = Math.min(8, st.starBudget + dt * (2.5 + Math.min(60, Math.max(0, excess - 40) / 12)));
      if (st.starBudget >= 1 && !starsQueued) {
        // Build the stars in idle time, so a frame is never held up by new page elements.
        starsQueued = true;
        const count = Math.min(6, Math.floor(st.starBudget));
        st.starBudget -= count;
        const force = 0.6 + Math.min(1.2, excess / 800);
        idle(() => {
          starsQueued = false;
          if (!alive) return;
          const box = el.getBoundingClientRect();
          skyBox = sky.current?.getBoundingClientRect() ?? null;
          for (let n = 0; n < count; n++) {
          const u = Math.random() * Math.PI * 2;
          const k = 1 + Math.sin(u) ** 2;
          const fx = 0.5 + (0.42 * Math.cos(u)) / k;
          const fy = 0.5 + (0.42 * Math.sin(u) * Math.cos(u)) / k;
          sparkle(box.left + fx * box.width, box.top + fy * box.height, 1, force);
          }
          skyBox = null;
        });
      }
      el.style.transform = `translate3d(${wave(7, 0.33, 4).toFixed(2)}px, ${(wave(6, 0.41, 5) - 4).toFixed(2)}px, 0)`;
      draw();
    };
    const play = () => {
      const run = ready && seen && !document.hidden && !still.matches;
      if (!run) { cancelAnimationFrame(frame); frame = 0; draw(); return; }
      if (frame) return;
      const before = { t: performance.now() };
      const loop = (now: number) => { step(now, before); frame = requestAnimationFrame(loop); };
      frame = requestAnimationFrame(loop);
    };

    const down = (e: PointerEvent) => {
      st.held = true;
      hand.spin = [0, 0, 0];
      st.lastX = e.clientX; st.lastY = e.clientY; st.lastT = e.timeStamp;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!st.held) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      const secs = Math.max(1, e.timeStamp - st.lastT) / 1000;
      // Free turn in any direction: it rolls the way the finger moves (right, left, up, down or slanting),
      // around the axis at right angles to the finger's path, and can turn all the way over.
      const k = 0.014;
      turnBy(dy, dx, 0, Math.hypot(dx, dy) * k);
      const sp = Math.min(9, (Math.hypot(dx, dy) * k) / secs);
      const len = Math.hypot(dx, dy) || 1;
      hand.spin = [(dy / len) * sp * 0.6 + hand.spin[0] * 0.4, (dx / len) * sp * 0.6 + hand.spin[1] * 0.4, 0];
      st.moved += Math.hypot(dx, dy);
      if (st.moved > 14) setHint(false);
      const fingerSpeed = Math.hypot(dx, dy) / secs;
      if (fingerSpeed > 60 && Math.random() < 0.5) sparkle(e.clientX, e.clientY, Math.min(4, 1 + Math.floor(fingerSpeed / 700)), 0.7 + Math.min(1, fingerSpeed / 2500));
      st.lastX = e.clientX; st.lastY = e.clientY; st.lastT = e.timeStamp;
      if (still.matches) draw();
    };
    const up = () => { st.held = false; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    const watch = new IntersectionObserver(([entry]) => { seen = Boolean(entry?.isIntersecting); play(); }, { rootMargin: "120px" });
    watch.observe(wrap);
    const sizes = new ResizeObserver(resize);
    const wake = () => play();
    document.addEventListener("visibilitychange", wake);

    (async () => {
      const fields = await buildFields();
      if (!alive) return;
      const program = gl.createProgram()!;
      for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { setFailed(true); return; }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const slot = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, FIELD, FIELD, 0, gl.RGBA, gl.FLOAT, fields);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      uRes = gl.getUniformLocation(program, "uRes");
      uRot = gl.getUniformLocation(program, "uRot");
      el.appendChild(canvas);
      ready = true;
      sizes.observe(el);
      resize();
      play();
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      watch.disconnect();
      sizes.disconnect();
      document.removeEventListener("visibilitychange", wake);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, []);

  if (failed) return null;
  return (
    // Same footprint as the coin's symbol mode: 1.75 × coin wide (coin 152 px, 120 px on phones), trimmed top and bottom.
    <div ref={host} className="jeeva-infinity relative">
      <div ref={sky} aria-hidden="true" className="pointer-events-none absolute -inset-40 overflow-visible" />
      <div ref={holder} role="img" aria-label="JEEVA infinity. Drag to spin." className="relative aspect-square w-full cursor-grab touch-none select-none active:cursor-grabbing" />
      {hint && (
        <span aria-hidden="true" className="coin-hand">
          <span className="coin-hand__move">
            <span className="coin-hand__trail" />
            <span className="coin-hand__tap" />
            <svg viewBox="0 0 24 24"><path d="M8.6 13.4V4.9a1.7 1.7 0 0 1 3.4 0v5.3a1.55 1.55 0 0 1 3.1 0v.7a1.5 1.5 0 0 1 3 .1v.7a1.35 1.35 0 0 1 2.7.1v3.7c0 3.4-2.3 5.9-5.6 5.9h-1.5c-2 0-3.6-.8-4.8-2.4l-4.3-4.4c-.6-.9-.4-1.9.4-2.4.7-.5 1.6-.4 2.2.3z" /><path d="M12 10.2v2.4M15.1 10.9v1.9M18.1 11.7v1.4" /></svg>
          </span>
        </span>
      )}
      {!dark && <span className="sr-only">JEEVA</span>}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A real-looking JEEVA paper shopping bag drawn with WebGL: ivory paper with a fine fibre texture, a die-cut
 * handle, side gussets that fold in, a folded top edge and a gold-foil logo that catches the light as it turns.
 * It turns slowly on its own; drag to spin it. Calls onFail when WebGL is not available, so a CSS bag can stand in.
 */

const VERT = `#version 300 es
in vec3 p; in vec3 n; in vec2 uv; in float side;
uniform float uTurn; uniform float uTip; uniform float uAspect;
out vec3 vN; out vec2 vUV; out float vSide; out vec3 vP;
void main() {
  float c = cos(uTurn), s = sin(uTurn);
  vec3 q = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vec3 m = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
  float ct = cos(uTip), st = sin(uTip);
  q = vec3(q.x, ct * q.y - st * q.z, st * q.y + ct * q.z);
  m = vec3(m.x, ct * m.y - st * m.z, st * m.y + ct * m.z);
  vN = m; vUV = uv; vSide = side; vP = q;
  float w = (3.4 - q.z) / 3.4;
  gl_Position = vec4(q.x * 1.18 / uAspect, q.y * 1.18 + 0.02, -q.z * 0.45 * w, w);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vN; in vec2 vUV; in float vSide; in vec3 vP;
uniform sampler2D uFace;
out vec4 color;
float grain(vec2 x) { return fract(sin(dot(x, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 N = normalize(vN);
  bool inside = N.z < 0.0;
  if (inside) N = -N;
  vec4 face = vec4(0.965, 0.94, 0.89, 1.0);
  float foil = 0.0;
  if (vSide < 1.5) {
    face = texture(uFace, vUV);
    if (face.a < 0.5) discard;
    foil = clamp((face.r - face.b - 0.18) * 4.0, 0.0, 1.0);
  } else if (vSide > 2.5) {
    face.rgb *= 0.86;
  }
  vec3 L = normalize(vec3(-0.55, 0.55, 0.75));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float diff = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(18.0, 60.0, foil)) * mix(0.06, 0.9, foil);
  float paper = 0.97 + 0.03 * grain(floor(vUV * 900.0) + vSide);
  vec3 base = inside ? face.rgb * vec3(0.82, 0.78, 0.7) : face.rgb;
  vec3 lit = base * (0.55 + 0.55 * diff) * paper + spec * mix(vec3(1.0), vec3(1.0, 0.86, 0.55), foil);
  if (inside) lit *= 0.72;
  color = vec4(lit, 1.0);
}`;

// Bag size in model units: half width, half height, half depth.
const W = 0.5;
const H = 0.62;
const D = 0.17;
const FOLD = 0.07;
// The top opening is 30% narrower than the base, so the bag looks gently closed.
const DT = D * 0.7;

function buildBag(): Float32Array {
  const out: number[] = [];
  const tri = (a: number[], b: number[], c: number[], n: number[], ua: number[], ub: number[], uc: number[], side: number) => {
    for (const [v, u] of [[a, ua], [b, ub], [c, uc]] as const) out.push(v[0]!, v[1]!, v[2]!, n[0]!, n[1]!, n[2]!, u[0]!, u[1]!, side);
  };
  const normal = (a: number[], b: number[], c: number[]) => {
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
    return n.map((x) => x / l);
  };
  // a, b, c, d go round the quad; outward says which way the normal must point.
  const quad = (a: number[], b: number[], c: number[], d: number[], outward: number[], uv: number[][], side: number) => {
    let n = normal(a, b, c);
    if (n[0]! * outward[0]! + n[1]! * outward[1]! + n[2]! * outward[2]! < 0) n = n.map((x) => -x);
    tri(a, b, c, n, uv[0]!, uv[1]!, uv[2]!, side);
    tri(a, c, d, n, uv[0]!, uv[2]!, uv[3]!, side);
  };
  const full = [[0, 1], [1, 1], [1, 0], [0, 0]];
  // front and back carry the printed face (the back is mirrored so its logo reads the right way round)
  quad([-W, -H, D], [W, -H, D], [W, H, DT], [-W, H, DT], [0, 0, 1], full, 0);
  quad([W, -H, -D], [-W, -H, -D], [-W, H, -DT], [W, H, -DT], [0, 0, -1], full, 1);
  // side gussets: each folds in to a crease down the middle
  for (const sx of [-1, 1]) {
    const x = sx * W;
    const xi = sx * (W - FOLD);
    // at the top the gusset folds in a little further, following the narrower opening
    const xt = sx * (W - FOLD * 1.25);
    quad([x, -H, D], [xi, -H, 0], [xt, H, 0], [x, H, DT], [sx, 0, 0.6], full, 2);
    quad([xi, -H, 0], [x, -H, -D], [x, H, -DT], [xt, H, 0], [sx, 0, -0.6], full, 2);
  }
  quad([-W, -H, -D], [W, -H, -D], [W, -H, D], [-W, -H, D], [0, -1, 0], full, 3);
  return new Float32Array(out);
}

// The printed face: ivory paper, folded top edge, die-cut handle (transparent), gold-foil JEEVA logo.
async function drawFace(): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 992;
  const g = canvas.getContext("2d")!;
  const paper = g.createLinearGradient(0, 0, 800, 992);
  paper.addColorStop(0, "#FBF8F1");
  paper.addColorStop(1, "#EEE6D6");
  g.fillStyle = paper;
  g.fillRect(0, 0, 800, 992);
  // paper fibres
  for (let i = 0; i < 2600; i += 1) {
    g.fillStyle = `rgba(120,96,60,${(Math.random() * 0.05).toFixed(3)})`;
    g.fillRect(Math.random() * 800, Math.random() * 992, Math.random() * 3 + 0.5, 0.8);
  }
  // folded top edge
  const fold = g.createLinearGradient(0, 0, 0, 96);
  fold.addColorStop(0, "#FFFDF8");
  fold.addColorStop(1, "#ECE3D2");
  g.fillStyle = fold;
  g.fillRect(0, 0, 800, 96);
  const crease = g.createLinearGradient(0, 96, 0, 120);
  crease.addColorStop(0, "rgba(110,84,48,0.22)");
  crease.addColorStop(1, "rgba(110,84,48,0)");
  g.fillStyle = crease;
  g.fillRect(0, 96, 800, 24);
  // bottom gusset line
  g.fillStyle = "rgba(110,84,48,0.16)";
  g.fillRect(0, 892, 800, 2);
  // gold foil wordmark
  await document.fonts.ready;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display-web").trim() || "Georgia";
  const foil = g.createLinearGradient(250, 0, 550, 0);
  foil.addColorStop(0, "#7A5A27");
  foil.addColorStop(0.45, "#C9A15C");
  foil.addColorStop(0.55, "#DDBB7C");
  foil.addColorStop(1, "#86642F");
  g.fillStyle = foil;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `600 136px ${family}`;
  if ("letterSpacing" in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "26px";
  g.fillText("JEEVA", 413, 490);
  g.fillRect(330, 584, 140, 4);
  g.font = `600 34px ${family}`;
  if ("letterSpacing" in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "12px";
  g.fillText("MADE TO BE YOURS", 406, 646);
  // die-cut handle: cut clean through the paper
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.roundRect(330, 142, 140, 44, 22);
  g.fill();
  g.globalCompositeOperation = "source-over";
  return canvas;
}

export default function PaperBagGL({ onFail }: { onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let frame = 0;
    let gl: WebGL2RenderingContext | null = null;
    const state = { turn: 0.55, velocity: -0.45, dragging: false, lastX: 0, lastT: 0, visible: true };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full";

    const cleanup: (() => void)[] = [];
    (async () => {
      gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
      if (!gl) return onFail();
      const program = gl.createProgram()!;
      for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return onFail();
      gl.useProgram(program);
      const bag = buildBag();
      const count = bag.length / 9;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, bag, gl.STATIC_DRAW);
      for (const [name, size, offset] of [["p", 3, 0], ["n", 3, 12], ["uv", 2, 24], ["side", 1, 32]] as const) {
        const slot = gl.getAttribLocation(program, name);
        if (slot < 0) continue;
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 36, offset);
      }
      const face = await drawFace();
      if (cancelled) return;
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      const uTurn = gl.getUniformLocation(program, "uTurn");
      const uTip = gl.getUniformLocation(program, "uTip");
      const uAspect = gl.getUniformLocation(program, "uAspect");
      const sharp = Math.max(2, Math.min(window.devicePixelRatio || 1, 3));
      const size = () => {
        canvas.width = Math.round(el.clientWidth * sharp);
        canvas.height = Math.round(el.clientHeight * sharp);
        gl!.viewport(0, 0, canvas.width, canvas.height);
      };
      size();
      el.replaceChildren(canvas);
      setReady(true);
      const lost = () => onFail();
      canvas.addEventListener("webglcontextlost", lost);
      window.addEventListener("resize", size);
      cleanup.push(() => { canvas.removeEventListener("webglcontextlost", lost); window.removeEventListener("resize", size); });

      // Turn by hand: drag sideways, let go and it eases back to its own slow turn.
      const down = (event: PointerEvent) => {
        canvas.setPointerCapture(event.pointerId);
        Object.assign(state, { dragging: true, lastX: event.clientX, lastT: performance.now(), velocity: 0 });
      };
      const move = (event: PointerEvent) => {
        if (!state.dragging) return;
        const now = performance.now();
        const dx = (event.clientX - state.lastX) * 0.012;
        state.turn += dx;
        state.velocity = dx / Math.max(0.016, (now - state.lastT) / 1000);
        state.lastX = event.clientX;
        state.lastT = now;
      };
      const up = () => { state.dragging = false; };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      cleanup.push(() => {
        canvas.removeEventListener("pointerdown", down);
        canvas.removeEventListener("pointermove", move);
        canvas.removeEventListener("pointerup", up);
        canvas.removeEventListener("pointercancel", up);
      });
      // Only draw while the bag is on screen.
      const watch = new IntersectionObserver(([entry]) => { state.visible = Boolean(entry?.isIntersecting); });
      watch.observe(el);
      cleanup.push(() => watch.disconnect());

      const base = still ? 0 : -0.45;
      let last = performance.now();
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!state.visible || !gl) return;
        if (!state.dragging) {
          state.velocity += (base - state.velocity) * Math.min(1, dt * 1.6);
          state.turn += state.velocity * dt;
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(uTurn, state.turn);
        gl.uniform1f(uTip, 0.2);
        gl.uniform1f(uAspect, canvas.width / canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      };
      frame = requestAnimationFrame(tick);
    })().catch(() => onFail());

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      cleanup.forEach((fn) => fn());
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [onFail]);

  return (
    <div className="relative mx-auto h-[220px] w-[200px]">
      {/* long soft shadow cast to the left, like light from the upper right */}
      <span aria-hidden="true" className={`absolute bottom-[26px] left-[6px] h-[18px] w-[150px] rounded-[50%] bg-black/60 blur-[9px] transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} style={{ transform: "skewX(-38deg)" }} />
      <div ref={host} role="img" aria-label="JEEVA paper shopping bag, drag to turn" className="relative h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" />
    </div>
  );
}

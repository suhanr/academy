"use client";

import { useEffect, useRef } from "react";
import {
  AdditiveBlending,
  AmbientLight,
  CanvasTexture,
  DirectionalLight,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { StackLabels } from "@/components/art/CommonSenseStack";

/**
 * The real 3D version of the hero's "common sense first, then AI" tower, in a circuit-board look: dark metal
 * slabs with glowing edges and traces, slim pillars that carry the flow upward, a floor grid fading into the dark.
 *
 * The slabs, pillars, ring and answer panel come from one Sculta model (models-src/commonsense-tower.sculta,
 * exported to public/models/commonsense-tower.glb). They are lit with a studio environment, so the bevelled
 * metal catches real highlights. The words are ordinary page text, placed each frame on the projected slab
 * corners, so they use the site's own font; a dark plate on each slab sits under them.
 *
 * Like the hero text, the tower follows the page scroll: as it comes into view the pieces rise and fade in
 * from the bottom up (common sense, the thinking layer, the tools, the answer), eased every frame. Pulses
 * climb the pillars, rings spread from the base, the traces breathe, the top slab and the answer float, the
 * answer is written out like an AI chat reply, and the camera sways a little, so it is never still. Drawing
 * stops while it is off screen or the tab is hidden.
 *
 * It is loaded only when WebGL is available and motion is allowed; otherwise (or on any error) the flat SVG
 * drawing in CommonSenseStack stays.
 */
const MODEL = "/models/commonsense-tower.glb";

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (u: number) => 1 - Math.pow(1 - u, 3);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// When each piece appears, along the tower's scroll progress (same order as the flat drawing).
const WHEN = {
  base: [0, 0.3],
  beam1: [0.24, 0.42],
  mid: [0.28, 0.54],
  beam2: [0.48, 0.64],
  top: [0.52, 0.8],
  answer: [0.78, 1],
} as const;
type Part = keyof typeof WHEN;

const RISE = 0.07; // metres a piece travels up while it appears
const EASE_RATE = 8;
const TARGET = new Vector3(0, 0.17, 0);
const FOV = 22;
const ELEV = (29 * Math.PI) / 180;
const AZ = Math.PI / 4;

const CYAN = "#58b3ff";

/** A seeded circuit pattern: glowing right-angle traces ending in nodes. */
function circuitTexture(seed: number) {
  const S = 1024;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  let r = seed * 7919 + 13;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = "rgba(88,179,255,0.9)";
  g.lineWidth = 5;
  g.lineJoin = "round";
  g.shadowColor = CYAN;
  g.shadowBlur = 14;
  for (let k = 0; k < 18; k++) {
    let x = 80 + rnd() * 860;
    let y = 80 + rnd() * 860;
    g.beginPath();
    g.moveTo(x, y);
    for (let n = 0; n < 4; n++) {
      if (n % 2 === 0) x += (rnd() - 0.5) * 380;
      else y += (rnd() - 0.5) * 380;
      x = clamp(x, 60, S - 60);
      y = clamp(y, 60, S - 60);
      g.lineTo(x, y);
    }
    g.stroke();
    g.fillStyle = "#9fd2ff";
    g.beginPath();
    g.arc(x, y, 12, 0, Math.PI * 2);
    g.fill();
  }
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The dark plate the slab's name sits on. */
function plateTexture() {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 192;
  const g = cv.getContext("2d")!;
  g.fillStyle = "rgba(2,10,28,0.86)";
  g.beginPath();
  g.roundRect(6, 6, 500, 180, 34);
  g.fill();
  g.strokeStyle = CYAN;
  g.lineWidth = 4;
  g.shadowColor = CYAN;
  g.shadowBlur = 10;
  g.stroke();
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A faint floor grid that fades into the dark. */
function floorTexture() {
  const S = 512;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  g.strokeStyle = "rgba(60,120,220,0.55)";
  g.lineWidth = 1.5;
  for (let i = 0; i <= 16; i++) {
    const p = (i / 16) * S;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, S);
    g.moveTo(0, p);
    g.lineTo(S, p);
    g.stroke();
  }
  g.globalCompositeOperation = "destination-in";
  const m = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  m.addColorStop(0, "rgba(0,0,0,1)");
  m.addColorStop(0.4, "rgba(0,0,0,0.55)");
  m.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = m;
  g.fillRect(0, 0, S, S);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function glowTexture() {
  const s = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, "rgba(70,140,255,0.6)");
  gr.addColorStop(1, "rgba(70,140,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  return new CanvasTexture(cv);
}

// ---- The answer panel: a small AI chat reply that is written out, line by line, again and again ----
const CHAT_W = 640;
const CHAT_H = 282;
const LOOP = 10; // seconds per reply
// Each line is a run of word-sized blocks (fractions of the line); a line fills up to `reach` of the width.
const CHAT_LINES: { reach: number; words: number[] }[] = [
  { reach: 0.96, words: [0.15, 0.1, 0.19, 0.12, 0.16, 0.1, 0.18] },
  { reach: 0.86, words: [0.2, 0.12, 0.14, 0.2, 0.11, 0.23] },
  { reach: 0.54, words: [0.22, 0.16, 0.3, 0.32] },
];
const WORDS_TOTAL = CHAT_LINES.reduce((n, l) => n + l.words.length, 0);

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, Math.max(0, w), h, Math.min(r, Math.max(0, w) / 2, h / 2));
  g.fill();
}

/** One frame of the reply at time `t`: dots while it "thinks", then the words appear one after another, with a blinking cursor. */
function drawChat(g: CanvasRenderingContext2D, t: number) {
  const ph = t % LOOP;
  g.clearRect(0, 0, CHAT_W, CHAT_H);
  const fadeOut = 1 - smooth(9.0, 9.8, ph);
  const pad = 30;
  // The assistant: a round avatar with a spark, and its name.
  const ax = pad + 28;
  const ay = 52;
  const grad = g.createLinearGradient(ax - 28, ay - 28, ax + 28, ay + 28);
  grad.addColorStop(0, "#9fd2ff");
  grad.addColorStop(1, "#2f7be0");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(ax, ay, 28, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff";
  g.beginPath();
  const sp = (cx: number, cy: number, r: number) => {
    g.moveTo(cx, cy - r);
    g.quadraticCurveTo(cx, cy, cx + r, cy);
    g.quadraticCurveTo(cx, cy, cx, cy + r);
    g.quadraticCurveTo(cx, cy, cx - r, cy);
    g.quadraticCurveTo(cx, cy, cx, cy - r);
  };
  sp(ax - 2, ay + 2, 15);
  sp(ax + 11, ay - 12, 6);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.7)";
  roundRect(g, ax + 44, ay - 14, 96, 11, 5.5);
  g.fillStyle = "rgba(255,255,255,0.28)";
  roundRect(g, ax + 44, ay + 4, 56, 9, 4.5);

  const x0 = pad;
  const full = CHAT_W - pad * 2;
  const y0 = 112;
  const step = 52;
  const bar = 22;
  const gap = 12;

  if (ph < 1.1) {
    // Thinking: three dots that rise one after another.
    for (let i = 0; i < 3; i++) {
      const up = Math.max(0, Math.sin(ph * 7 - i * 0.9)) * 7;
      g.fillStyle = `rgba(255,255,255,${0.45 + 0.4 * (up / 7)})`;
      g.beginPath();
      g.arc(x0 + 12 + i * 30, y0 + bar / 2 - up, 7, 0, Math.PI * 2);
      g.fill();
    }
    return;
  }
  // Writing: words appear one by one over about 6.5 s; the last one grows in.
  const written = clamp((ph - 1.1) / 6.4) * WORDS_TOTAL;
  let n = 0;
  let cursor: { x: number; y: number } | null = null;
  for (let li = 0; li < CHAT_LINES.length; li++) {
    const L = CHAT_LINES[li];
    const lineW = full * L.reach;
    const sum = L.words.reduce((a, b) => a + b, 0);
    let x = x0;
    const y = y0 + li * step;
    for (const wd of L.words) {
      const k = clamp(written - n);
      n++;
      const w = (lineW - gap * (L.words.length - 1)) * (wd / sum);
      if (k > 0) {
        g.fillStyle = `rgba(170,222,255,${0.95 * fadeOut})`;
        roundRect(g, x, y, w * smooth(0, 1, k), bar, 11);
        cursor = { x: x + w * smooth(0, 1, k) + 7, y };
      }
      x += w + gap;
    }
  }
  // The cursor blinks at the end of what is written; once done it keeps blinking, then the reply fades.
  if (cursor && Math.floor(ph * 2.4) % 2 === 0) {
    g.fillStyle = `rgba(88,179,255,${fadeOut})`;
    roundRect(g, cursor.x, cursor.y - 4, 8, bar + 8, 3);
  }
}

type Fade = { mat: Material & { opacity: number; transparent: boolean }; max: number; part: Part };

export default function CommonSenseStack3D({ labels, onReady, onFail }: { labels: StackLabels; onReady: () => void; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const cb = useRef({ onReady, onFail });
  useEffect(() => {
    cb.current = { onReady, onFail };
  });

  useEffect(() => {
    const host = canvasHost.current;
    const boxEl = box.current;
    const wordsEl = words.current;
    const text = { ...labels, tags: [...labels.tags] };
    if (!host || !boxEl || !wordsEl) return;

    let disposed = false;
    let raf = 0;
    let renderer: WebGLRenderer | null = null;
    const disposables: { dispose: () => void }[] = [];
    const cleanups: (() => void)[] = [];

    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      cb.current.onFail();
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);
    const glRenderer = renderer;
    cleanups.push(() => {
      glRenderer.dispose();
      glRenderer.domElement.remove();
    });

    const scene = new Scene();
    const pmrem = new PMREMGenerator(glRenderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    disposables.push(env, pmrem);

    const camera = new PerspectiveCamera(FOV, 1, 0.05, 20);

    const groups: Record<string, Group> = {};
    const fades: Fade[] = [];
    const part = (name: string, p: Part, mat: MeshPhysicalMaterial | MeshBasicMaterial, root: Object3D, max = 1) => {
      const mesh = root.getObjectByName(name) as Mesh | undefined;
      if (!mesh) return null;
      mesh.material = mat;
      const g = groups[p] ?? (groups[p] = new Group());
      const holder = new Group(); // keeps the mesh's own transform; the holder floats
      mesh.parent?.remove(mesh);
      holder.add(mesh);
      g.add(holder);
      fades.push({ mat, max, part: p });
      disposables.push(mat);
      return holder;
    };

    const pulses: { mesh: Mesh; x0: number; z0: number; y0: number; y1: number; delay: number; mat: MeshBasicMaterial; part: Part }[] = [];
    const circuits: { mat: MeshBasicMaterial; part: Part; phase: number }[] = [];
    const ripples: { mesh: Mesh; mat: MeshBasicMaterial; delay: number }[] = [];
    let chatHolder: Group | null = null;
    let chat: { g: CanvasRenderingContext2D; tex: CanvasTexture; last: number } | null = null;
    const slabTop: Record<string, number> = { base: 0.026, mid: 0.135, top: 0.231 };

    new GLTFLoader().load(
      MODEL,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        const metal = (extra: ConstructorParameters<typeof MeshPhysicalMaterial>[0] = {}) =>
          new MeshPhysicalMaterial({ color: "#081634", metalness: 0.55, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.25, envMapIntensity: 0.4, ...extra });
        const neon = (mesh: Mesh, holder: Object3D, p: Part) => {
          const m = new LineBasicMaterial({ color: CYAN, transparent: true });
          const e = new LineSegments(new EdgesGeometry(mesh.geometry, 25), m);
          e.position.copy(mesh.position);
          e.quaternion.copy(mesh.quaternion);
          e.scale.copy(mesh.scale);
          holder.add(e);
          fades.push({ mat: m, max: 1, part: p });
          disposables.push(m, e.geometry);
        };

        // The slabs: dark metal, a glowing edge, glowing traces on top, and a plate where the name goes.
        const plateTex = plateTexture();
        disposables.push(plateTex);
        const slabSpec = [
          ["base", "base", 0.16, 0.026, 0.08],
          ["mid", "mid", 0.12, 0.135, 0.036],
          ["top", "top", 0.085, 0.231, 0],
        ] as const;
        slabSpec.forEach(([name, p, half, y, front], i) => {
          const mesh = root.getObjectByName(name) as Mesh | undefined;
          if (!mesh) return;
          const holder = part(name, p, metal(), root);
          if (holder) neon(mesh, holder, p);
          const g = groups[p];
          const ct = circuitTexture(i + 1);
          disposables.push(ct);
          const cm = new MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 });
          disposables.push(cm);
          const circuit = new Mesh(new PlaneGeometry(half * 1.9, half * 1.9), cm);
          circuit.rotation.x = -Math.PI / 2;
          circuit.position.y = y + 0.0008;
          g.add(circuit);
          circuits.push({ mat: cm, part: p, phase: i * 1.7 });
          const pm = new MeshBasicMaterial({ map: plateTex, transparent: true, depthWrite: false, opacity: 0 });
          disposables.push(pm);
          const pw = half * (i === 1 ? 1.5 : 1.35);
          const plate = new Mesh(new PlaneGeometry(pw, pw * (192 / 512) * 1.1), pm);
          plate.rotation.order = "YXZ";
          plate.rotation.y = AZ;
          plate.rotation.x = -Math.PI / 2;
          plate.position.set(Math.sin(AZ) * front, y + 0.0016, Math.cos(AZ) * front);
          g.add(plate);
          fades.push({ mat: pm, max: 1, part: p });
          disposables.push(circuit.geometry, plate.geometry);
        });
        // Floor grid under the base.
        const ft = floorTexture();
        disposables.push(ft);
        const fm = new MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, opacity: 0 });
        disposables.push(fm);
        const floor = new Mesh(new PlaneGeometry(0.95, 0.95), fm);
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.02;
        (groups.base ?? (groups.base = new Group())).add(floor);
        fades.push({ mat: fm, max: 0.6, part: "base" });
        disposables.push(floor.geometry);

        // The answer: a dark metal panel with a glowing edge; the reply is drawn live on a screen in front of it.
        const chatMesh = root.getObjectByName("chat") as Mesh | undefined;
        chatHolder = part("chat", "answer", metal({ metalness: 0.2, roughness: 0.45, envMapIntensity: 0.15 }), root);
        if (chatHolder && chatMesh) neon(chatMesh, chatHolder, "answer");
        part("chat_tail", "answer", metal(), root);
        const cv = document.createElement("canvas");
        cv.width = CHAT_W;
        cv.height = CHAT_H;
        const cg = cv.getContext("2d");
        if (cg) {
          const tex = new CanvasTexture(cv);
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = 4;
          const m = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
          const screen = new Mesh(new PlaneGeometry(0.144, 0.144 * (CHAT_H / CHAT_W)), m);
          screen.position.set(0, 0.3, 0.0053);
          (groups.answer ?? (groups.answer = new Group())).add(screen);
          fades.push({ mat: m, max: 1, part: "answer" });
          disposables.push(tex, m, screen.geometry);
          chat = { g: cg, tex, last: -1 };
        }

        // Pillars between the layers, and pulses climbing each of them.
        part("pillars1", "beam1", new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.8 }), root, 0.8);
        part("pillars2", "beam2", new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.8 }), root, 0.8);
        const sphere = new SphereGeometry(0.0045, 16, 12);
        disposables.push(sphere);
        const spans: [Part, number, number, number][] = [["beam1", 0.095, 0.03, 0.111], ["beam2", 0.066, 0.139, 0.209]];
        for (const [p, c, y0, y1] of spans) {
          [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz], idx) => {
            const m = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0 });
            disposables.push(m);
            const mesh = new Mesh(sphere, m);
            (groups[p] ?? (groups[p] = new Group())).add(mesh);
            pulses.push({ mesh, x0: sx * c, z0: sz * c, y0, y1, delay: idx * 0.37, mat: m, part: p });
          });
        }
        // Rings spreading from the base, drawn from the model's ring.
        const ringSrc = root.getObjectByName("ring") as Mesh | undefined;
        if (ringSrc) {
          for (const delay of [0, 2]) {
            const m = new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, depthWrite: false });
            disposables.push(m);
            const mesh = new Mesh(ringSrc.geometry, m);
            (groups.base ?? (groups.base = new Group())).add(mesh);
            ripples.push({ mesh, mat: m, delay });
          }
        }
        // Soft glow under each slab, like light spilling on the air below it.
        const tex = glowTexture();
        disposables.push(tex);
        const plane = new PlaneGeometry(1, 1);
        disposables.push(plane);
        for (const [p, y, size] of [["base", 0.0, 0.6], ["mid", 0.113, 0.46], ["top", 0.209, 0.34]] as const) {
          const m = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.2 });
          disposables.push(m);
          const mesh = new Mesh(plane, m);
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.y = y;
          mesh.scale.setScalar(size);
          (groups[p] ?? (groups[p] = new Group())).add(mesh);
          fades.push({ mat: m, max: 0.2, part: p });
        }

        for (const g of Object.values(groups)) scene.add(g);

        // Lights: a key from the upper right front, a cool rim from behind.
        const key = new DirectionalLight(0xffffff, 0.5);
        key.position.set(0.6, 1.2, 0.9);
        const rim = new DirectionalLight(0x6aa8ff, 0.6);
        rim.position.set(-0.9, 0.5, -0.8);
        scene.add(key, rim, new AmbientLight(0x9fb8ff, 0.25));

        start();
      },
      undefined,
      () => {
        if (!disposed) cb.current.onFail();
      },
    );

    // ---- the words, placed on the projected corners each frame ----
    const mk = (cls: string, text: string) => {
      const el = document.createElement("div");
      el.className = cls;
      el.textContent = text;
      el.style.cssText = "position:absolute;left:0;top:0;white-space:nowrap;will-change:transform,opacity;opacity:0;";
      wordsEl.appendChild(el);
      return el;
    };
    const tagDots: HTMLElement[] = [];
    const tagEls = text.tags.map((t) => mk("", t));
    for (let i = 0; i < 3; i++) {
      const d = mk("", "");
      d.style.cssText += "width:7px;height:7px;border-radius:50%;background:#bcd8ff;";
      tagDots.push(d);
    }
    const L = {
      base: mk("", text.base),
      mid: mk("", text.mid),
      top: mk("", text.top),
      n1: mk("", text.n1),
      step1: mk("", text.step1),
      n2: mk("", text.n2),
      step2: mk("", text.step2),
      tick1: mk("", ""),
      tick2: mk("", ""),
    };
    for (const t of [L.tick1, L.tick2]) t.style.cssText += "height:1px;background:rgba(255,255,255,0.6);";

    // ---- sizing, scroll and the frame loop ----
    let W = 0;
    let H = 0;
    let target = 0;
    let cur = 0;
    let dist = 1.6;
    const fit = () => {
      // Pull the camera back until the tower, its left-hand words and the floating panel all fit.
      const probes: Vector3[] = [];
      for (const [y, half] of [[0, 0.16], [0.247, 0.085]] as const) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) probes.push(new Vector3(sx * half, y, sz * half));
      }
      probes.push(new Vector3(0, 0.345, 0), new Vector3(0, -0.01, 0));
      let lo = 0.8;
      let hi = 6;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2;
        place(mid, 0);
        const ok = probes.every((p) => {
          const q = p.clone().project(camera);
          return q.z > -1 && q.z < 1 && Math.abs(q.y) <= 0.93 && q.x >= -0.86 && q.x <= 0.93;
        });
        if (ok) hi = mid;
        else lo = mid;
      }
      dist = hi;
    };
    const place = (d: number, t: number) => {
      const az = AZ + Math.sin(t * 0.45) * 0.07;
      camera.position.set(TARGET.x + d * Math.sin(az) * Math.cos(ELEV), TARGET.y + d * Math.sin(ELEV), TARGET.z + d * Math.cos(az) * Math.cos(ELEV));
      camera.lookAt(TARGET);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
    };
    const resize = () => {
      const r = boxEl.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      glRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      glRenderer.setSize(W, H, false);
      camera.aspect = W / H;
      fit();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(boxEl);
    cleanups.push(() => ro.disconnect());

    const read = () => {
      const r = boxEl.getBoundingClientRect();
      const vh = window.innerHeight;
      target = clamp((vh * 0.65 - r.top) / (vh * 0.5));
    };
    window.addEventListener("scroll", read, { passive: true });
    cleanups.push(() => window.removeEventListener("scroll", read));

    let visible = true;
    const io = new IntersectionObserver((e) => {
      visible = e[0]?.isIntersecting ?? true;
      if (visible && !raf && started) raf = requestAnimationFrame(frame);
    }, { rootMargin: "120px" });
    io.observe(boxEl);
    cleanups.push(() => io.disconnect());

    const v = new Vector3();
    const proj = (x: number, y: number, z: number) => {
      v.set(x, y, z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
    };
    /** Screen position of the left-most and right-most corner of a slab's top face, and its screen width. */
    const slabSpan = (half: number, y: number) => {
      let left = { x: Infinity, y: 0 };
      let right = { x: -Infinity, y: 0 };
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const p = proj(sx * half, y, sz * half);
          if (p.x < left.x) left = p;
          if (p.x > right.x) right = p;
        }
      }
      return { left, right, width: right.x - left.x };
    };
    const put = (el: HTMLElement, x: number, y: number, o: number, anchor = "0,-50%") => {
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(${anchor.split(",")[0]},${anchor.split(",")[1]})`;
      el.style.opacity = o.toFixed(3);
    };

    let started = false;
    let last = 0;
    let time = 0;
    const u = (p: Part) => ease(clamp((cur - WHEN[p][0]) / (WHEN[p][1] - WHEN[p][0])));
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !visible || document.hidden) return;
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      time += dt;
      cur += (target - cur) * (1 - Math.exp(-dt * EASE_RATE));

      // Pieces: rise and fade in, bottom up.
      const uu: Record<Part, number> = { base: u("base"), beam1: u("beam1"), mid: u("mid"), beam2: u("beam2"), top: u("top"), answer: u("answer") };
      const bob = (ph: number) => Math.sin(time * ((2 * Math.PI) / 7) + ph) * 0.0045;
      for (const [p, g] of Object.entries(groups) as [Part, Group][]) {
        const k = uu[p];
        g.position.y = -(1 - k) * RISE + (p === "top" ? bob(0) : p === "answer" ? bob(0.6) : 0);
        g.visible = k > 0.002;
      }
      for (const f of fades) {
        const k = uu[f.part];
        f.mat.opacity = k * f.max;
        f.mat.transparent = k < 0.999 || f.max < 1;
      }
      for (const c of circuits) c.mat.opacity = uu[c.part] * (0.58 + 0.17 * Math.sin(time * 1.4 + c.phase));
      // Pulses on the pillars and rings from the base.
      for (const p of pulses) {
        const ph = (((time + p.delay) % 1.5) + 1.5) % 1.5 / 1.5;
        p.mesh.position.set(p.x0, p.y0 + (p.y1 - p.y0) * ph, p.z0);
        p.mat.opacity = uu[p.part] * smooth(0, 0.15, ph) * (1 - smooth(0.85, 1, ph));
      }
      for (const r of ripples) {
        const ph = (((time + r.delay) % 4) + 4) % 4 / 4; // two rings, 2 s apart, 4 s a cycle
        r.mesh.scale.set(0.55 + 0.63 * ph, 1, 0.55 + 0.63 * ph);
        r.mat.opacity = uu.base * 0.5 * (1 - ph);
      }
      if (chat && uu.answer > 0.01 && time - chat.last > 1 / 30) {
        chat.last = time;
        drawChat(chat.g, time);
        chat.tex.needsUpdate = true;
      }

      place(dist, time);

      // Words.
      // (each group's own rise and float is included, so the words travel with their slab)
      const gy = (p: Part) => groups[p]?.position.y ?? 0;
      const b = slabSpan(0.16, slabTop.base + gy("base"));
      const m = slabSpan(0.12, slabTop.mid + gy("mid"));
      const t = slabSpan(0.085, slabTop.top + gy("top"));
      const sc = b.width / 450; // pixels per drawing unit, taken from the base
      // The left and right corners of a square slab seen from a corner sit at the height of its centre.
      const mid = (s: { left: { x: number; y: number }; right: { x: number; y: number } }) => ({ x: (s.left.x + s.right.x) / 2, y: (s.left.y + s.right.y) / 2 });
      // Seen from above, the slab above hides the middle of the one below: the base and middle words sit on the
      // part of the top face nearer the viewer, where it is clear.
      const toward = (half: number, y: number, k: number) => proj(Math.sin(AZ) * half * k, y, Math.cos(AZ) * half * k);
      const cb2 = toward(0.16, slabTop.base + gy("base"), 0.5);
      const cm = toward(0.12, slabTop.mid + gy("mid"), 0.3);
      const ct = mid(t);
      const place3 = (el: HTMLElement, c: { x: number; y: number }, size: number, weight: number, color: string, o: number) => {
        el.style.fontSize = `${size.toFixed(1)}px`;
        el.style.fontWeight = String(weight);
        el.style.color = color;
        el.style.lineHeight = "1.1";
        put(el, c.x, c.y, o, "-50%,-50%");
      };
      place3(L.base, cb2, b.width * 0.06, 700, "#ffffff", uu.base);
      place3(L.mid, cm, m.width * 0.056, 700, "#ffffff", uu.mid);
      place3(L.top, ct, t.width * 0.06, 700, "#ffffff", uu.top);

      // Step 1 beside the base, step 2 beside the tools slab, the three tags beside the thinking layer.
      const side = (el: HTMLElement, x: number, y: number, size: number, weight: number, o: number, dim = false) => {
        el.style.fontSize = `${size.toFixed(1)}px`;
        el.style.fontWeight = String(weight);
        el.style.color = "#fff";
        el.style.lineHeight = "1.1";
        if (dim) el.style.letterSpacing = "0.14em";
        put(el, x, y, dim ? o * 0.65 : o, "-100%,-50%");
      };
      const tick = (el: HTMLElement, x: number, y: number, o: number) => {
        el.style.width = `${(22 * sc).toFixed(1)}px`;
        put(el, x - 10 * sc, y + 8 * sc, o, "0,0");
      };
      side(L.n1, b.left.x - 18 * sc, b.left.y - 14 * sc, 14 * sc, 400, uu.base, true);
      side(L.step1, b.left.x - 18 * sc, b.left.y + 22 * sc, 26 * sc, 700, uu.base);
      tick(L.tick1, b.left.x, b.left.y, uu.base);
      const tl = t.left;
      side(L.n2, tl.x - 18 * sc, tl.y - 14 * sc, 14 * sc, 400, uu.top, true);
      side(L.step2, tl.x - 18 * sc, tl.y + 22 * sc, 26 * sc, 700, uu.top);
      tick(L.tick2, tl.x, tl.y, uu.top);
      tagEls.forEach((el, i) => {
        const y = m.left.y + (i - 1) * 34 * sc;
        side(el, m.left.x - 22 * sc, y, 18 * sc, 600, uu.mid);
        const d = tagDots[i];
        const o = uu.mid;
        d.style.transform = `translate3d(${(m.left.x - 10 * sc - 3.5).toFixed(1)}px,${(y - 3.5).toFixed(1)}px,0)`;
        d.style.opacity = o.toFixed(3);
      });

      glRenderer.render(scene, camera);
      if (!started) return;
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      resize();
      read();
      cur = target;
      started = true;
      frame(performance.now());
      cb.current.onReady();
    };

    return () => {
      disposed = true;
      started = false;
      cancelAnimationFrame(raf);
      for (const c of cleanups) c();
      for (const d of disposables) d.dispose();
      scene.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      wordsEl.replaceChildren();
    };
  }, [labels]);

  return (
    <div ref={box} className="absolute inset-0">
      <div ref={canvasHost} className="absolute inset-0" />
      <div ref={words} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible" />
    </div>
  );
}

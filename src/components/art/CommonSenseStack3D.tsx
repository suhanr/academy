"use client";

import { useEffect, useRef } from "react";
import {
  AdditiveBlending,
  AmbientLight,
  BufferAttribute,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { StackLabels } from "@/components/art/CommonSenseStack";

/**
 * The real 3D version of the hero's "common sense first, then AI" tower.
 *
 * The slabs, the inlay, the rings, the beams and the answer panel come from one Sculta model
 * (models-src/commonsense-tower.sculta, exported to public/models/commonsense-tower.glb). They are lit with
 * a studio environment, so the bevelled edges catch real highlights and reflections. The words are ordinary
 * page text, placed each frame on the projected slab corners, so they use the site's own font.
 *
 * Like the hero text, the tower follows the page scroll: as it comes into view the pieces rise and fade in
 * from the bottom up (common sense, the thinking layer, the tools, the answer), eased every frame. Pulses
 * climb the beams, rings spread from the base, the top slab and the answer float, and the camera sways a
 * little, so it is never still. Drawing stops while it is off screen or the tab is hidden.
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

const SLAB_COLORS = {
  topA: new Color("#dce9ff"),
  topB: new Color("#93b8f6"),
  leftA: new Color("#4b86f2"),
  leftB: new Color("#1d4fb0"),
  rightA: new Color("#2468de"),
  rightB: new Color("#0c3a86"),
  under: new Color("#0a2c66"),
};

/** Paints the slab: a light top, a lighter blue left side and a darker right side, each fading with height. */
function paintSlab(geo: BufferGeometry) {
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const h = Math.max(1e-6, bb.max.y - bb.min.y);
  const w = Math.max(1e-6, bb.max.x - bb.min.x);
  const out = new Float32Array(pos.count * 3);
  const c = new Color();
  const side = new Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = nor.getY(i);
    const nx = nor.getX(i);
    const nz = nor.getZ(i);
    const gy = clamp((pos.getY(i) - bb.min.y) / h);
    const gd = clamp(((pos.getX(i) + pos.getZ(i)) / w + 1) / 2);
    const sideBlend = clamp(0.5 + (nx - nz) * 0.9);
    side.copy(SLAB_COLORS.leftA).lerp(SLAB_COLORS.leftB, 1 - gy);
    c.copy(SLAB_COLORS.rightA).lerp(SLAB_COLORS.rightB, 1 - gy).lerp(side, 1 - sideBlend);
    const top = new Color().copy(SLAB_COLORS.topA).lerp(SLAB_COLORS.topB, gd);
    c.lerp(top, smooth(0.35, 0.85, ny));
    c.lerp(SLAB_COLORS.under, smooth(-0.3, -0.8, ny));
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new BufferAttribute(out, 3));
}

function glowTexture() {
  const s = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, "rgba(207,227,255,0.55)");
  gr.addColorStop(1, "rgba(207,227,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  return new CanvasTexture(cv);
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

    const pulses: { mesh: Mesh; x0: number; y0: number; y1: number; delay: number; mat: MeshBasicMaterial; part: Part }[] = [];
    const ripples: { mesh: Mesh; mat: MeshBasicMaterial; delay: number }[] = [];
    let chatHolder: Group | null = null;
    let barMats: MeshBasicMaterial[] = [];
    const slabTop: Record<string, number> = { base: 0.026, mid: 0.135, top: 0.231 };

    new GLTFLoader().load(
      MODEL,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        const physical = (extra: ConstructorParameters<typeof MeshPhysicalMaterial>[0] = {}) => new MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.18, envMapIntensity: 0.35, ...extra });

        for (const [name, p] of [["base", "base"], ["mid", "mid"], ["top", "top"]] as const) {
          const mesh = root.getObjectByName(name) as Mesh | undefined;
          if (!mesh) continue;
          paintSlab(mesh.geometry);
          part(name, p, physical({ vertexColors: true }), root);
        }
        // The recessed inlay in the base: a soft, glowing disc.
        part("base_inlay", "base", new MeshBasicMaterial({ color: "#9cc4ff", transparent: true, opacity: 0.3 }), root, 0.3);
        // The answer: dark smoked glass with three glowing lines of text.
        chatHolder = part("chat", "answer", physical({ color: "#232a39", roughness: 0.18, clearcoat: 1, envMapIntensity: 1.1 }), root);
        part("chat_tail", "answer", physical({ color: "#232a39", roughness: 0.18, clearcoat: 1 }), root);
        barMats = ["bar1", "bar2", "bar3"].map((n) => {
          const m = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 });
          part(n, "answer", m, root, 0.85);
          return m;
        });
        // Beams between the slabs.
        part("beam1", "beam1", new MeshBasicMaterial({ color: "#bcd8ff", transparent: true, opacity: 0.6 }), root, 0.6);
        part("beam2", "beam2", new MeshBasicMaterial({ color: "#bcd8ff", transparent: true, opacity: 0.6 }), root, 0.6);
        // The answer panel and its tail float together with the top slab's rhythm.
        if (chatHolder) chatHolder.userData.float = true;

        // Pulses climbing the beams.
        const sphere = new SphereGeometry(0.0075, 16, 12);
        disposables.push(sphere);
        const beamSpans: [Part, number, number][] = [["beam1", 0.03, 0.111], ["beam2", 0.139, 0.209]];
        for (const [p, y0, y1] of beamSpans) {
          for (let k = 0; k < 2; k++) {
            const m = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0 });
            disposables.push(m);
            const mesh = new Mesh(sphere, m);
            (groups[p] ?? (groups[p] = new Group())).add(mesh);
            pulses.push({ mesh, x0: 0, y0, y1, delay: k * 1.3, mat: m, part: p });
          }
        }
        // Rings spreading from the base, drawn from the model's ring.
        const ringSrc = root.getObjectByName("ring") as Mesh | undefined;
        if (ringSrc) {
          for (const delay of [0, 2]) {
            const m = new MeshBasicMaterial({ color: "#bcd8ff", transparent: true, opacity: 0, depthWrite: false });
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
      // Pulses on the beams, rings from the base, shimmer on the answer's lines.
      for (const p of pulses) {
        const ph = (((time + p.delay) % 1.5) + 1.5) % 1.5 / 1.5;
        p.mesh.position.set(0, p.y0 + (p.y1 - p.y0) * ph, 0);
        p.mat.opacity = uu[p.part] * smooth(0, 0.15, ph) * (1 - smooth(0.85, 1, ph));
      }
      for (const r of ripples) {
        const ph = (((time + r.delay) % 4) + 4) % 4 / 4; // two rings, 2 s apart, 4 s a cycle
        r.mesh.scale.set(0.55 + 0.63 * ph, 1, 0.55 + 0.63 * ph);
        r.mat.opacity = uu.base * 0.5 * (1 - ph);
      }
      barMats.forEach((m, i) => {
        m.opacity = uu.answer * (0.62 + 0.28 * (0.5 + 0.5 * Math.sin(time * 1.6 - i * 0.9)));
      });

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
      place3(L.base, cb2, b.width * 0.06, 700, "#06204a", uu.base);
      place3(L.mid, cm, m.width * 0.056, 700, "#06204a", uu.mid);
      place3(L.top, ct, t.width * 0.06, 700, "#06204a", uu.top);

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

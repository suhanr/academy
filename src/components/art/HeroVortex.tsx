"use client";

import { useEffect, useRef } from "react";

/**
 * A vortex of thin strands drawn on a canvas behind the hero: about ninety strands wind around a
 * narrow waist like a twisting funnel, small dots ride along them and a few comets sweep through.
 * Blue and white only, drawn faint so it reads as depth, not as content.
 *
 * Each frame every strand is placed in 3D (radius by height, a slow twist), tilted a little towards
 * the viewer and projected. Strands further away are drawn dimmer. Segments are batched by depth so
 * a frame costs only a handful of strokes. It stops while the page is hidden or the hero is off
 * screen, and with reduced motion it draws a single still frame.
 */
const TAU = Math.PI * 2;
const SAMPLES = 34;
const TILT = 0.28; // radians the funnel leans towards the viewer
const CT = Math.cos(TILT);
const ST = Math.sin(TILT);
const BANDS = 4; // depth bands: far to near

const smooth = (u: number) => u * u * (3 - 2 * u);
/** Funnel radius at height t (0 top, 1 bottom): wide at the top, narrow waist, a little wider at the bottom. */
const radiusAt = (t: number) => {
  const waistAt = 0.45;
  return t < waistAt ? 410 + (80 - 410) * smooth(t / waistAt) : 80 + (145 - 80) * smooth((t - waistAt) / (1 - waistAt));
};

type Comet = { strand: number; t: number; speed: number; len: number };

export function HeroVortex() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;";
    el.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      el.removeChild(canvas);
      return;
    }

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let strands = 80;
    let comets: Comet[] = [];
    let phases: number[] = [];
    let wobble: number[] = [];
    let dots: { strand: number; t: number; speed: number }[] = [];
    let rot = 0;
    let raf = 0;
    let last = 0;
    let visible = true;

    const build = () => {
      strands = w < 700 ? 54 : 90;
      phases = Array.from({ length: strands }, (_, i) => (i / strands) * TAU);
      wobble = Array.from({ length: strands }, (_, i) => i * 1.7);
      dots = Array.from({ length: Math.round(strands * 0.8) }, (_, i) => ({ strand: (i * 7) % strands, t: ((i * 0.381) % 1), speed: 0.018 + ((i * 13) % 10) * 0.0035 }));
      comets = Array.from({ length: w < 700 ? 4 : 7 }, (_, i) => ({ strand: (i * 11 + 3) % strands, t: (i * 0.29) % 1, speed: 0.05 + (i % 3) * 0.02, len: 0.08 + (i % 3) * 0.03 }));
    };

    const resize = () => {
      const r = el.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      build();
      draw();
    };

    // Project a point of the funnel (strand phase, height t) to the screen.
    const cx = () => (w < 900 ? w * 0.5 : w * 0.66);
    const cy = () => (w < 900 ? h * 0.5 : h * 0.44);
    const place = (i: number, t: number, unit: number, out: number[]) => {
      const r = radiusAt(t) * unit;
      const a = phases[i] + 0.4 * t * Math.PI + Math.sin(t * 6 + wobble[i]) * 0.06 + rot;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      const py = (t - 0.5) * 560 * unit;
      const y2 = py * CT - pz * ST;
      const z2 = py * ST + pz * CT;
      const f = 1500 * unit;
      const k = f / (f + z2);
      out[0] = cx() + px * k;
      out[1] = cy() + y2 * k;
      out[2] = z2 / (480 * unit); // roughly -1 (near) .. 1 (far)
    };

    const pt = [0, 0, 0];
    const pt2 = [0, 0, 0];
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const unit = Math.min(w < 900 ? w * 0.9 : w * 0.62, h * 1.25) / 900;
      const faint = w < 700 ? 0.7 : 1;

      // Strands, batched by depth band so far ones are dimmer.
      const paths: Path2D[] = Array.from({ length: BANDS }, () => new Path2D());
      for (let i = 0; i < strands; i++) {
        let prevX = 0;
        let prevY = 0;
        for (let s = 0; s <= SAMPLES; s++) {
          place(i, s / SAMPLES, unit, pt);
          if (s > 0) {
            const band = Math.min(BANDS - 1, Math.max(0, Math.floor(((1 - pt[2]) / 2) * BANDS)));
            paths[band].moveTo(prevX, prevY);
            paths[band].lineTo(pt[0], pt[1]);
          }
          prevX = pt[0];
          prevY = pt[1];
        }
      }
      ctx.lineWidth = 1;
      for (let b = 0; b < BANDS; b++) {
        ctx.strokeStyle = `rgba(255,255,255,${(0.05 + b * 0.07) * faint})`;
        ctx.stroke(paths[b]);
      }

      // Dots riding the strands.
      ctx.fillStyle = `rgba(214,232,255,${0.55 * faint})`;
      for (const d of dots) {
        place(d.strand, d.t, unit, pt);
        const near = 1 - (pt[2] + 1) / 2;
        const r = (0.8 + near * 1.4) * (w < 700 ? 0.9 : 1);
        ctx.globalAlpha = 0.3 + near * 0.7;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Comets: a short fading trail with a bright head.
      for (const c of comets) {
        const steps = 10;
        for (let s = 0; s < steps; s++) {
          const t0 = c.t - (s / steps) * c.len;
          const t1 = c.t - ((s + 1) / steps) * c.len;
          if (t1 < 0 || t0 > 1) continue;
          place(c.strand, Math.min(1, Math.max(0, t0)), unit, pt);
          place(c.strand, Math.min(1, Math.max(0, t1)), unit, pt2);
          ctx.strokeStyle = `rgba(150,200,255,${(1 - s / steps) * 0.7 * faint})`;
          ctx.lineWidth = 2 - (s / steps) * 1.2;
          ctx.beginPath();
          ctx.moveTo(pt[0], pt[1]);
          ctx.lineTo(pt2[0], pt2[1]);
          ctx.stroke();
        }
        place(c.strand, Math.min(1, Math.max(0, c.t)), unit, pt);
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 1.8, 0, TAU);
        ctx.fill();
      }
      ctx.lineWidth = 1;
    };

    const tick = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      rot += dt * 0.12;
      for (const d of dots) d.t = (d.t + d.speed * dt) % 1;
      for (const c of comets) {
        c.t += c.speed * dt;
        if (c.t - c.len > 1) {
          c.t = 0;
          c.strand = (c.strand + 17) % strands;
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (reduced || raf || !visible || document.hidden) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
    });
    io.observe(el);
    const onVis = () => (document.hidden ? undefined : start());
    document.addEventListener("visibilitychange", onVis);
    resize();
    start();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      el.removeChild(canvas);
    };
  }, []);

  return <div ref={box} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" />;
}

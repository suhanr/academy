"use client";

import { useEffect, useRef } from "react";

/**
 * A "vortex field" behind the hero: about ninety thin white strands wind around a huge chalice-shaped
 * funnel (very wide at the top, a narrow waist low in the frame, a little wider again at the bottom),
 * small dots drift down along them and a few blue comets sweep through. The cursor pushes strands
 * aside as it passes. Black, white and the site's blue only.
 *
 * Each frame every strand is placed in 3D (radius by height, a slow twist), tilted a little towards
 * the viewer and projected. Strands further away are drawn dimmer. Segments are batched by depth so
 * a frame costs only a handful of strokes. It stops while the page is hidden or the hero is off
 * screen, and with reduced motion it draws a single still frame.
 */
const TAU = Math.PI * 2;
const SPEED = 0.4; // how fast everything moves, relative to the first version: slow and heavy (the twist turns once in about two minutes)
const SAMPLES = 40;
const TILT = 0.24; // radians the funnel leans towards the viewer
const CT = Math.cos(TILT);
const ST = Math.sin(TILT);
const BANDS = 5; // depth bands: far to near
const TOP_R = 410;
const WAIST_R = 80;
// Desktop: waist low in the frame, a fairly wide base. Phone: a slimmer waist and a tighter base.
const SHAPE = {
  wide: { waistAt: 0.79, bottomR: 145 },
  narrow: { waistAt: 0.7, bottomR: 105 },
};
type Shape = (typeof SHAPE)["wide"];
const TWIST = 0.4 * Math.PI;

const smooth = (u: number) => u * u * (3 - 2 * u);
/** Funnel radius at height t (0 top, 1 bottom). */
const radiusAt = (t: number, sh: Shape) =>
  t < sh.waistAt ? TOP_R + (WAIST_R - TOP_R) * smooth(t / sh.waistAt) : WAIST_R + (sh.bottomR - WAIST_R) * smooth((t - sh.waistAt) / (1 - sh.waistAt));

type Comet = { strand: number; t: number; speed: number; len: number };
type Dot = { strand: number; t: number; speed: number; r: number; a: number };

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
    const finePointer = window.matchMedia?.("(pointer: fine)").matches ?? false;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let unit = 1;
    let shape: Shape = SHAPE.wide;
    let strands = 80;
    let comets: Comet[] = [];
    let dots: Dot[] = [];
    let phases: number[] = [];
    let wobble: number[] = [];
    let rot = 0;
    let raf = 0;
    let last = 0;
    let visible = true;
    // Cursor, in canvas pixels; `push` eases 0..1 so strands settle back when the cursor leaves.
    let mx = -9999;
    let my = -9999;
    let push = 0;
    let pushTo = 0;

    const build = () => {
      shape = w < 700 ? SHAPE.narrow : SHAPE.wide;
      strands = w < 700 ? 72 : 90;
      phases = Array.from({ length: strands }, (_, i) => (i / strands) * TAU);
      wobble = Array.from({ length: strands }, (_, i) => i * 1.7);
      const n = Math.round(strands * (w < 700 ? 1.4 : 1.7));
      dots = Array.from({ length: n }, (_, i) => ({
        strand: (i * 7) % strands,
        t: (i * 0.381) % 1,
        speed: 0.02 + ((i * 13) % 10) * 0.004,
        r: 0.6 + ((i * 29) % 10) * 0.11,
        a: 0.35 + ((i * 17) % 10) * 0.06,
      }));
      comets = Array.from({ length: w < 700 ? 4 : 8 }, (_, i) => ({
        strand: (i * 11 + 3) % strands,
        t: (i * 0.23) % 1,
        speed: 0.07 + (i % 3) * 0.025,
        len: 0.1 + (i % 3) * 0.04,
      }));
    };

    const resize = () => {
      const r = el.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      // Radius units to pixels: the waist is about 90px across the half-width on a 1280x580 frame.
      unit = w < 900 ? Math.min(h / 560, w * 0.0023) : Math.max(h / 560, w / 1250);
      build();
      draw();
    };

    // Project a point of the funnel (strand phase, height t) to the screen.
    const cx = () => w * 0.5;
    const waistY = () => h * shape.waistAt;
    const funnelH = () => h * 1.12;
    const reach = () => 170 * Math.min(1.4, unit);
    const power = () => 80 * Math.min(1.4, unit);
    const place = (i: number, t: number, out: number[]) => {
      const r = radiusAt(t, shape) * unit;
      const a = phases[i] + TWIST * t + Math.sin(t * 6 + wobble[i]) * 0.06 + rot;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      const py = (t - shape.waistAt) * funnelH();
      const y2 = py * CT - pz * ST;
      const z2 = py * ST + pz * CT;
      const f = 1500 * unit;
      const k = f / (f + z2);
      let sx = cx() + px * k;
      let sy = waistY() + y2 * k;
      if (push > 0.001) {
        const dx = sx - mx;
        const dy = sy - my;
        const R = reach();
        const d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          const d = Math.sqrt(d2) || 1;
          const q = 1 - d / R;
          const m = q * q * power() * push;
          sx += (dx / d) * m;
          sy += (dy / d) * m;
        }
      }
      out[0] = sx;
      out[1] = sy;
      out[2] = z2 / (480 * unit); // roughly -1 (near) .. 1 (far)
    };

    const pt = [0, 0, 0];
    const pt2 = [0, 0, 0];
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const faint = w < 700 ? 0.75 : 1;

      // Strands, batched by depth band so far ones are dimmer.
      const paths: Path2D[] = Array.from({ length: BANDS }, () => new Path2D());
      for (let i = 0; i < strands; i++) {
        let prevX = 0;
        let prevY = 0;
        for (let s = 0; s <= SAMPLES; s++) {
          place(i, s / SAMPLES, pt);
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
        ctx.strokeStyle = `rgba(255,255,255,${(0.1 + b * 0.11) * faint})`;
        ctx.stroke(paths[b]);
      }

      // Dots drifting down the strands.
      ctx.fillStyle = "#e6f0ff";
      for (const d of dots) {
        place(d.strand, d.t, pt);
        const near = 1 - (pt[2] + 1) / 2;
        ctx.globalAlpha = Math.min(1, d.a * (0.4 + near * 0.8)) * faint;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], d.r * (0.8 + near * 0.6), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Comets: a fading blue trail with a bright head and a soft glow.
      for (const c of comets) {
        const steps = 12;
        for (let s = 0; s < steps; s++) {
          const t0 = c.t - (s / steps) * c.len;
          const t1 = c.t - ((s + 1) / steps) * c.len;
          if (t1 < 0 || t0 > 1) continue;
          place(c.strand, Math.min(1, Math.max(0, t0)), pt);
          place(c.strand, Math.min(1, Math.max(0, t1)), pt2);
          ctx.strokeStyle = `rgba(130,185,255,${(1 - s / steps) * 0.85 * faint})`;
          ctx.lineWidth = 2.2 - (s / steps) * 1.4;
          ctx.beginPath();
          ctx.moveTo(pt[0], pt[1]);
          ctx.lineTo(pt2[0], pt2[1]);
          ctx.stroke();
        }
        if (c.t >= 0 && c.t <= 1) {
          place(c.strand, c.t, pt);
          ctx.fillStyle = `rgba(120,180,255,${0.16 * faint})`;
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 7, 0, TAU);
          ctx.fill();
          ctx.fillStyle = `rgba(255,255,255,${0.95 * faint})`;
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 1.9, 0, TAU);
          ctx.fill();
        }
      }
      ctx.lineWidth = 1;
    };

    const tick = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      rot += dt * 0.14 * SPEED;
      push += (pushTo - push) * Math.min(1, dt * 6);
      for (const d of dots) d.t = (d.t + d.speed * dt * SPEED) % 1;
      for (const c of comets) {
        c.t += c.speed * dt * SPEED;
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

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) {
        pushTo = 0;
        return;
      }
      mx = x;
      my = y;
      pushTo = 1;
    };
    const onLeave = () => {
      pushTo = 0;
    };
    if (finePointer && !reduced) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }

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
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      el.removeChild(canvas);
    };
  }, []);

  return <div ref={box} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" />;
}

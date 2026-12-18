/**
 * The hero's animated backdrop, in the site's own colours only: blue, white and black.
 * Four layers, all plain CSS (no script), all slow and soft so the text stays the focus:
 *  1. light pools: big radial glows (white-blue and deep blue) that drift and breathe,
 *  2. a beam: a thin cone of white light that slowly sweeps from the top right,
 *  3. a grid floor: perspective lines that glide toward the viewer along the dark bottom edge,
 *  4. a vignette: black pulled in from the corners so the picture feels deep.
 * Reduced motion shows the still picture (the global rule stops every animation).
 */
export function HeroBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="hb-pool absolute -left-[12%] top-[8%] h-[70%] w-[55%] bg-[radial-gradient(closest-side,rgb(120_180_255/0.34),transparent)]" style={{ "--dur": "13s", "--dx": "9%", "--dy": "6%" } as React.CSSProperties} />
      <span className="hb-pool absolute right-[-10%] top-[-12%] h-[75%] w-[60%] bg-[radial-gradient(closest-side,rgb(255_255_255/0.22),transparent)]" style={{ "--dur": "17s", "--dx": "-8%", "--dy": "10%", animationDelay: "-5s" } as React.CSSProperties} />
      <span className="hb-pool absolute bottom-[8%] left-[28%] h-[55%] w-[50%] bg-[radial-gradient(closest-side,rgb(25_90_200/0.55),transparent)]" style={{ "--dur": "15s", "--dx": "12%", "--dy": "-8%", animationDelay: "-9s" } as React.CSSProperties} />

      <span className="hb-beam absolute -right-[25%] -top-[40%] h-[190%] w-[90%] bg-[conic-gradient(from_200deg_at_70%_0%,transparent_0deg,rgb(255_255_255/0.1)_16deg,transparent_34deg)]" />

      <div className="hb-floor absolute inset-x-0 bottom-0 h-[34%] dt:h-[30%]">
        <span className="hb-grid absolute -inset-x-[40%] bottom-0 h-[220%]" />
      </div>

      <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,transparent_55%,rgb(1_9_22/0.55)_100%)]" />
    </div>
  );
}

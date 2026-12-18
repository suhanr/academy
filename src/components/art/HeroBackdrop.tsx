/**
 * The hero's animated backdrop, in the site's own colours only: blue, white and black.
 * Three layers, plain CSS (no script), so the text stays the focus:
 *  1. light pools: big still radial glows (white-blue and deep blue) that give the blue some depth,
 *  2. a grid floor: perspective lines that glide toward the viewer along the dark bottom edge,
 *  3. a vignette: black pulled in from the corners so the picture feels deep.
 * The only motion here is the grid floor. (Moving colour shades were taken out on purpose.)
 */
export function HeroBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="absolute -left-[12%] top-[8%] h-[70%] w-[55%] bg-[radial-gradient(closest-side,rgb(120_180_255/0.34),transparent)]" />
      <span className="absolute right-[-10%] top-[-12%] h-[75%] w-[60%] bg-[radial-gradient(closest-side,rgb(255_255_255/0.22),transparent)]" />
      <span className="absolute bottom-[8%] left-[28%] h-[55%] w-[50%] bg-[radial-gradient(closest-side,rgb(25_90_200/0.55),transparent)]" />


      <div className="hb-floor absolute inset-x-0 bottom-0 h-[34%] dt:h-[30%]">
        <div className="hb-plane absolute -inset-x-[40%] bottom-0 h-[220%]">
          <span className="hb-grid absolute inset-x-0 -top-[64px] bottom-0" />
        </div>
      </div>

      <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,transparent_55%,rgb(1_9_22/0.55)_100%)]" />
    </div>
  );
}

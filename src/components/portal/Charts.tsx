// Small dependency-free charts drawn with HTML and one SVG line. Bars carry a title for hover and
// the whole chart has a text summary for screen readers (the parent passes `summary`).

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

export type BarDatum = { label: string; value: number; display: string };

export function BarChart({ data, summary, format }: { data: BarDatum[]; summary: string; format: (v: number) => string }) {
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => max * f);
  return (
    <figure className="overflow-x-clip">
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden="true" className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-2">
        <div className="relative h-56">
          {ticks.map((v) => (
            <span key={v} className="mono absolute right-0 text-slate-400" style={{ bottom: `${(v / max) * 100}%`, transform: "translateY(50%)" }}>
              {format(v)}
            </span>
          ))}
        </div>
        <div className="relative h-56">
          {ticks.map((v) => (
            <span key={v} className="absolute inset-x-0 border-t border-slate-100" style={{ bottom: `${(v / max) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-2 sm:gap-4">
            {data.map((d) => (
              <div key={d.label} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${d.label}: ${d.display}`}>
                <div className="w-full origin-bottom rounded-t-sm bg-brand-500 transition-colors group-hover:bg-brand-700" style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 3 : 0 }} />
                <span className="mono pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-sm bg-ink px-1.5 py-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100">{d.display}</span>
              </div>
            ))}
          </div>
        </div>
        <span />
        <div className="flex gap-2 sm:gap-4">
          {data.map((d) => (
            <span key={d.label} className="min-w-0 flex-1 truncate text-center text-xs text-slate-500">
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

export type ComboDatum = { label: string; bar: number; line: number; barDisplay: string; lineDisplay: string };

/** Bars on the left axis (e.g. revenue) and a line on the right axis (e.g. new students). */
export function ComboChart({ data, summary, barLegend, lineLegend, formatBar, formatLine }: { data: ComboDatum[]; summary: string; barLegend: string; lineLegend: string; formatBar: (v: number) => string; formatLine: (v: number) => string }) {
  const maxBar = niceMax(Math.max(...data.map((d) => d.bar)));
  // Counts: keep at least 0-4 on the axis so the ticks stay whole numbers.
  const maxLine = Math.max(4, niceMax(Math.max(...data.map((d) => d.line))));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const n = data.length;
  const points = data.map((d, i) => `${((i + 0.5) / n) * 100},${100 - (d.line / maxLine) * 100}`).join(" ");
  return (
    <figure className="overflow-x-clip">
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden="true">
        <div className="mb-4 flex flex-wrap justify-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-5 bg-brand-500" />
            {barLegend}
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-0.5 w-5 bg-amber-500" />
            {lineLegend}
          </span>
        </div>
        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2rem] gap-1 sm:grid-cols-[3.25rem_minmax(0,1fr)_2.5rem] sm:gap-2">
          <div className="relative h-64">
            {ticks.map((f) => (
              <span key={f} className="mono absolute right-0 text-slate-400" style={{ bottom: `${f * 100}%`, transform: "translateY(50%)" }}>
                {formatBar(maxBar * f)}
              </span>
            ))}
          </div>
          <div className="relative h-64">
            {ticks.map((f) => (
              <span key={f} className="absolute inset-x-0 border-t border-slate-100" style={{ bottom: `${f * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex items-end">
              {data.map((d) => (
                <div key={d.label} className="group relative flex h-full min-w-0 flex-1 items-end px-1 sm:px-5 lg:px-8" title={`${d.label}: ${d.barDisplay} / ${d.lineDisplay}`}>
                  <div className="w-full rounded-t-sm bg-brand-500 transition-colors group-hover:bg-brand-700" style={{ height: `${(d.bar / maxBar) * 100}%`, minHeight: d.bar > 0 ? 3 : 0 }} />
                </div>
              ))}
            </div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
              <polyline points={points} fill="none" stroke="#f59e0b" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
            {data.map((d, i) => (
              <span key={d.label} className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-amber-500" style={{ left: `${((i + 0.5) / n) * 100}%`, bottom: `${(d.line / maxLine) * 100}%` }} />
            ))}
          </div>
          <div className="relative h-64">
            {ticks.map((f) => (
              <span key={f} className="mono absolute left-0 text-amber-600" style={{ bottom: `${f * 100}%`, transform: "translateY(50%)" }}>
                {formatLine(maxLine * f)}
              </span>
            ))}
          </div>
          <span />
          <div className="flex">
            {data.map((d) => (
              <span key={d.label} className="min-w-0 flex-1 truncate text-center text-xs text-slate-500">
                {d.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}

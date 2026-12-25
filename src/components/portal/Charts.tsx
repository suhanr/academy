import type { ReactNode } from "react";

// A small chart without a library: HTML bars on one axis, drawn on the server.

/** Whole-number steps so that four or five lines reach above the highest value. */
export function axisTicks(max: number): number[] {
  const rough = Math.max(1, max / 4);
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough && Number.isInteger(s))!;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

export type WeekBar = {
  key: string;
  /** Two short lines under the bar: the day, and the month where it changes. */
  day: string;
  month: string;
  /** The week in words, for the hover text and the table. */
  label: string;
  value: number;
  display: string;
};

/** One measure over some weeks. The last bar is the running week and is drawn lighter. */
export function WeekBars({ data, summary, format, tableLabel, weekHead, valueHead }: { data: WeekBar[]; summary: string; format: (v: number) => string; tableLabel: ReactNode; weekHead: string; valueHead: string }) {
  const ticks = axisTicks(Math.max(...data.map((d) => d.value)));
  const top = ticks[ticks.length - 1];
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const cap = "pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[13px] leading-none";
  return (
    <figure>
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden="true" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div className="relative mt-6 h-48 text-right text-[13px] leading-none text-slate-600">
          {/* The longest tick sets the width of the column. */}
          <span className="invisible">{ticks.map(format).reduce((a, b) => (b.length > a.length ? b : a))}</span>
          {ticks.map((v) => (
            <span key={v} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(v / top) * 100}%` }}>
              {format(v)}
            </span>
          ))}
        </div>
        <div className="relative mt-6 h-48">
          {ticks.map((v) => (
            <span key={v} className={`absolute inset-x-0 border-t ${v === 0 ? "border-slate-400" : "border-slate-100"}`} style={{ bottom: `${(v / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {data.map((d, i) => (
              <div key={d.key} className="group relative flex h-full min-w-0 flex-1 items-end justify-center hover:bg-slate-950/[0.03]">
                <div className={`relative w-[62%] max-w-6 ${i === data.length - 1 ? "bg-brand-300" : "bg-brand-600"}`} style={{ height: `${(d.value / top) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }}>
                  {i === peak ? <span className={`${cap} -top-5 font-medium text-slate-950 group-hover:opacity-0`}>{d.display}</span> : null}
                </div>
                <span className={`${cap} bottom-full z-10 -mb-8 bg-ink px-2.5 py-2 text-white opacity-0 transition-opacity group-hover:opacity-100 ${i < 2 ? "left-0! translate-x-0!" : i > data.length - 3 ? "left-auto! right-0 translate-x-0!" : ""}`}>
                  {d.label}: {d.display}
                </span>
              </div>
            ))}
          </div>
        </div>
        <span />
        <div className="mt-2 flex text-center text-[13px] leading-tight text-slate-600">
          {data.map((d) => (
            <span key={d.key} className="min-w-0 flex-1">
              <span className="block text-slate-950">{d.day}</span>
              <span className="block">{d.month}</span>
            </span>
          ))}
        </div>
      </div>
      <details className="mt-3">
        <summary className="flex min-h-11 items-center text-[15px] font-medium text-brand-700">{tableLabel}</summary>
        <table className="w-full text-[16px]">
          <thead className="text-left text-[15px] text-slate-600">
            <tr className="border-b border-slate-300">
              <th scope="col" className="py-2 font-normal">{weekHead}</th>
              <th scope="col" className="py-2 text-right font-normal">{valueHead}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.key} className="border-b border-slate-200">
                <th scope="row" className="py-2 text-left font-normal">{d.label}</th>
                <td className="py-2 text-right">{d.display}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

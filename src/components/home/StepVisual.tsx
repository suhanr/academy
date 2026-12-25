import { Icon } from "@/components/ui/Icon";
import type { MessageKey } from "@/lib/i18n";

/** Small product-like illustrations for the four method steps. Content comes from i18n; nothing here is live data. */
export function StepVisual({ step, t }: { step: number; t: (key: MessageKey) => string }) {
  const panel = "w-full p-3 text-sm tb:p-5";
  if (step === 1) {
    const rows = [
      { w: "a1" as const, p: 94 },
      { w: "a2" as const, p: 4 },
      { w: "a3" as const, p: 2 },
    ];
    return (
      <div className={`${panel} bg-ink/40 ring-1 ring-white/15`}>
        <p className="text-xl">
          {t("home.demo.q")} <span className="caret text-brand-200" />
        </p>
        <ul className="mt-5 space-y-2.5">
          {rows.map((r) => (
            <li key={r.w} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3">
              <span>{t(`home.demo.${r.w}`)}</span>
              <span className="h-2 bg-white/15">
                <span className="block h-full bg-white" style={{ width: `${r.p}%` }} />
              </span>
              <span className="label text-right text-white/60">{r.p}%</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (step === 2) {
    const parts = ["role", "context", "task", "format"] as const;
    return (
      <div className={`${panel} space-y-2`}>
        {parts.map((p, i) => (
          <div key={p} className="grid grid-cols-[4.5rem_1fr] gap-3 tb:grid-cols-[5.5rem_1fr] bg-white/[0.08] px-3 py-2.5" style={{ marginLeft: `${i * 0.5}rem` }}>
            <span className="label pt-0.5 text-sky">{t(`home.demo.${p}`)}</span>
            <span>{t(`home.demo.${p}Text` as MessageKey)}</span>
          </div>
        ))}
      </div>
    );
  }
  if (step === 3) {
    const lines = [
      { k: "check1" as const, ok: true },
      { k: "check2" as const, ok: false },
      { k: "check3" as const, ok: true },
    ];
    return (
      <div className={`${panel} space-y-2 bg-white text-slate-900`}>
        {lines.map((l) => (
          <div key={l.k} className={`flex items-start justify-between gap-3 px-3 py-2.5 ${l.ok ? "bg-paper" : "bg-amber-50 ring-1 ring-amber-300"}`}>
            <span>{t(`home.demo.${l.k}`)}</span>
            <span className={`label shrink-0 ${l.ok ? "text-brand-700" : "text-amber-700"}`}>{l.ok ? t("home.demo.ok") : t("home.demo.flag")}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={`${panel} space-y-2`}>
      {(["apply1", "apply2", "apply3"] as const).map((k) => (
        <div key={k} className="flex items-center gap-3 bg-white px-3 py-3 text-slate-950">
          <span className="flex h-6 w-6 items-center justify-center bg-brand-600 text-white">
            <Icon name="check" className="h-3.5 w-3.5" />
          </span>
          {t(`home.demo.${k}`)}
        </div>
      ))}
    </div>
  );
}

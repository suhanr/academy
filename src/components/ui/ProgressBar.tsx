export function ProgressBar({ percent, label, className = "" }: { percent: number; label: string; className?: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`h-2 overflow-hidden rounded-full bg-slate-200 ${className}`}
    >
      <div className={`h-full rounded-full ${value === 100 ? "bg-emerald-500" : "bg-indigo-600"} transition-[width] duration-500`} style={{ width: `${value}%` }} />
    </div>
  );
}

export function ProgressBar({ percent, label, className = "" }: { percent: number; label: string; className?: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} className={`h-2 overflow-hidden bg-slate-950/12 ${className}`}>
      <div className="h-full bg-brand-600 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${value}%` }} />
    </div>
  );
}

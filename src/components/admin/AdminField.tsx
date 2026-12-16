type Common = {
  id: string;
  name: string;
  label: string;
  required?: boolean;
  hint?: string;
  defaultValue?: string | number | null;
  maxLength?: number;
  rows?: number;
  options?: Array<{ value: string; label: string }>;
};

const inputClass =
  "block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 shadow-[inset_0_1px_2px_rgba(10,20,36,0.05)] transition-colors hover:border-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";

/** A labelled input or textarea for the admin forms. Server-component safe (no hooks). */
export function AdminField({
  id,
  name,
  label,
  required = false,
  hint,
  defaultValue,
  maxLength,
  rows,
  options,
  kind = "text",
}: Common & { kind?: "text" | "email" | "textarea" | "number" | "url" | "datetime" | "select" }) {
  const hintId = hint ? `${id}-hint` : undefined;
  const value = defaultValue === null || defaultValue === undefined ? undefined : String(defaultValue);
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {kind === "select" ? (
        <select id={id} name={name} defaultValue={value ?? ""} aria-describedby={hintId} className={inputClass}>
          {(options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : kind === "textarea" ? (
        <textarea
          id={id}
          name={name}
          required={required}
          defaultValue={value}
          maxLength={maxLength}
          rows={Math.max(3, rows ?? 5)}
          aria-describedby={hintId}
          className={inputClass}
        />
      ) : (
        <input
          id={id}
          name={name}
          // Prices and minutes are text so that Bangla digits can be typed; the server converts them.
          type={kind === "email" ? "email" : kind === "datetime" ? "datetime-local" : "text"}
          inputMode={kind === "number" ? "numeric" : kind === "email" ? "email" : kind === "url" ? "url" : undefined}
          pattern={kind === "number" ? "[0-9০-৯]*" : undefined}
          autoComplete="off"
          required={required}
          defaultValue={value}
          maxLength={maxLength}
          aria-describedby={hintId}
          className={inputClass}
        />
      )}
      {hint ? (
        <p id={hintId} className="text-xs text-slate-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

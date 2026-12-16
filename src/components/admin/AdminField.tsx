type Common = {
  id: string;
  name: string;
  label: string;
  required?: boolean;
  hint?: string;
  defaultValue?: string | number | null;
  maxLength?: number;
};

const inputClass =
  "block w-full rounded border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900";

/** A labelled input or textarea for the admin forms. Server-component safe (no hooks). */
export function AdminField({
  id,
  name,
  label,
  required = false,
  hint,
  defaultValue,
  maxLength,
  kind = "text",
}: Common & { kind?: "text" | "email" | "textarea" | "number" | "url" }) {
  const hintId = hint ? `${id}-hint` : undefined;
  const value = defaultValue === null || defaultValue === undefined ? undefined : String(defaultValue);
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {kind === "textarea" ? (
        <textarea
          id={id}
          name={name}
          required={required}
          defaultValue={value}
          maxLength={maxLength}
          rows={5}
          aria-describedby={hintId}
          className={inputClass}
        />
      ) : (
        <input
          id={id}
          name={name}
          // Prices and minutes are text so that Bangla digits can be typed; the server converts them.
          type={kind === "email" ? "email" : "text"}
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

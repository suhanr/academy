"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { LessonBlockKind } from "@/lib/lesson-blocks";
import { digitsOf, useEnv, type BuilderKey, type Question, type Say } from "./context";

export const BLOCK: Record<LessonBlockKind, { label: BuilderKey; icon: IconName }> = {
  VIDEO: { label: "builder.block.video", icon: "video" },
  TEXT: { label: "builder.block.text", icon: "file" },
  QUIZ: { label: "builder.block.quiz", icon: "quiz" },
  PRACTICE: { label: "builder.block.practice", icon: "target" },
  FILE: { label: "builder.block.file", icon: "layers" },
  LIVE: { label: "builder.block.live", icon: "calendar" },
};

export const FIELD = "block w-full border border-slate-300 bg-white px-3 py-2.5 text-[16px] outline-none transition-colors placeholder:text-slate-400 hover:border-slate-400 focus:border-brand-600 focus:outline-2 focus:outline-offset-0 focus:outline-brand-600/25";
/** A field without a box of its own, for rows that are one already. */
export const BARE = "min-h-12 w-full bg-transparent py-3 text-[16px] leading-normal outline-none placeholder:text-slate-400 focus:underline focus:decoration-brand-600 focus:decoration-2 focus:underline-offset-8";
export const QUIET = "inline-flex min-h-11 cursor-pointer items-center gap-2 px-3 text-[15px] font-medium text-brand-600 hover:bg-brand-50 disabled:cursor-default disabled:text-slate-400 disabled:hover:bg-transparent";
/** Makes a small button easy to hit with a finger without making it look bigger. */
export const HIT = "relative before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']";

/** A field for one line of text that grows with it instead of hiding its end. */
export function Line({ value, onChange, onKeyDown, className = "", ...rest }: Omit<ComponentProps<"textarea">, "value" | "onChange"> & { value: string; onChange: (value: string) => void }) {
  return (
    <span className="grid min-w-0 flex-1">
      <textarea
        {...rest}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(e) => {
          // Enter also confirms a word in some Bangla keyboards; that one is not ours.
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onKeyDown?.(e);
        }}
        className={`col-start-1 row-start-1 resize-none overflow-hidden ${className}`}
      />
      {/* The same text gives the field its height. */}
      <span aria-hidden="true" className={`invisible col-start-1 row-start-1 whitespace-pre-wrap break-words ${className}`}>{value || rest.placeholder}{" "}</span>
    </span>
  );
}

/** A name that is written in place. */
export function Name({ id, value, label, placeholder, max, className = "", onChange, onEnter }: {
  id: string;
  value: string;
  label: string;
  placeholder: string;
  max: number;
  className?: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
}) {
  return (
    <span className={`flex min-w-0 flex-1 ${className}`}>
      <Line
        id={id}
        value={value}
        aria-label={label}
        placeholder={placeholder}
        maxLength={max}
        spellCheck={false}
        onChange={onChange}
        onKeyDown={(e) => (onEnter ? onEnter() : e.currentTarget.blur())}
        className="w-full border-b border-transparent bg-transparent py-1 text-inherit outline-none [font:inherit] placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-600"
      />
    </span>
  );
}

export function Trash({ label, onClick, className = "" }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`grid h-11 w-10 shrink-0 cursor-pointer place-items-center self-center text-slate-400 hover:text-rose-600 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      </svg>
    </button>
  );
}

export function Switch({ on, label, hint, onChange }: { on: boolean; label: string; hint?: string; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <button type="button" role="switch" aria-checked={on} aria-describedby={hint ? id : undefined} onClick={() => onChange(!on)} className="flex min-h-11 w-full cursor-pointer items-center gap-4 text-left">
      <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 transition-colors ${on ? "bg-brand-600" : "bg-slate-400"}`}>
        <span className={`absolute top-1 h-5 w-5 bg-white transition-[left] motion-reduce:transition-none ${on ? "left-6" : "left-1"}`} />
      </span>
      <span>
        <span className="block text-[16px] font-medium">{label}</span>
        {hint ? <span id={id} className="block text-[15px] leading-snug text-slate-600">{hint}</span> : null}
      </span>
    </button>
  );
}

/** A number typed in Bangla or English digits; empty means null. Out-of-range values wait until they fit. */
export function NumberField({ label, value, min, max, unit, placeholder, onChange, className = "" }: { label: string; value: number | null; min: number; max: number; unit?: string; placeholder?: string; onChange: (value: number | null) => void; className?: string }) {
  const { num } = useEnv();
  const show = (n: number | null) => (n === null ? "" : num(n).replace(/,/g, ""));
  const [text, setText] = useState(show(value));
  const [known, setKnown] = useState(value);
  // Changed from outside (undo, the length of a new video): show that instead of what was typed.
  if (value !== known) {
    setKnown(value);
    setText(show(value));
  }
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[15px] font-medium">{label}</span>
      <span className="flex items-center gap-2">
        <input
          inputMode="numeric"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            const digits = digitsOf(e.target.value, String(max).length);
            const n = digits === "" ? null : Number(digits);
            setText(show(n));
            if (n !== null && (n < min || n > max)) return;
            setKnown(n);
            onChange(n);
          }}
          onBlur={() => setText(show(value))}
          className={`${FIELD} w-28!`}
        />
        {unit ? <span className="text-[15px] text-slate-600">{unit}</span> : null}
      </span>
    </label>
  );
}

/** A place to drop a file on; a click or Enter opens the file chooser. */
export function FileDrop({ accept, multiple = false, title, hint, onFiles, children, className = "" }: { accept: string; multiple?: boolean; title: string; hint?: string; onFiles: (files: File[]) => void; children?: ReactNode; className?: string }) {
  const [hot, setHot] = useState(false);
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setHot(true);
      }}
      onDragLeave={() => setHot(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setHot(false);
        const files = [...e.dataTransfer.files];
        if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
      }}
      className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 border-2 border-dashed px-5 py-8 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-500 ${hot ? "border-brand-600 bg-brand-100" : "border-slate-300 bg-paper hover:border-brand-600"} ${className}`}
    >
      {children ?? <Icon name="plus" className="h-6 w-6 text-brand-600" />}
      <span className="text-[17px] font-medium">{title}</span>
      {hint ? <span className="text-[15px] leading-snug text-slate-600">{hint}</span> : null}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </label>
  );
}

export const hasFiles = (e: DragEvent): boolean => e.dataTransfer.types.includes("Files");

const MENU_WIDTH = 184;

/** The "+" of a lesson: a button that opens the list of blocks the lesson does not have yet. */
export function AddMenu({ kinds, label, className, children, onPick }: { kinds: readonly LessonBlockKind[]; label: string; className: string; children: ReactNode; onPick: (kind: LessonBlockKind) => void }) {
  const { t } = useEnv();
  const [open, setOpen] = useState<{ up: boolean; shift: number } | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(null);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(null);
      button.current?.focus();
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const items = [...box.current!.querySelectorAll<HTMLElement>("[role=menuitem]")];
    items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
  };

  return (
    <span ref={box} className="relative" onKeyDown={onKeyDown} onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(null)}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        onClick={(e) => {
          const at = e.currentTarget.getBoundingClientRect();
          // Upwards when there is no room below, and never past the left edge of a small screen.
          setOpen(open ? null : { up: window.innerHeight - at.bottom < kinds.length * 48 + 24, shift: Math.max(0, MENU_WIDTH + 8 - at.right) });
        }}
        className={className}
      >
        {children}
      </button>
      {open ? (
        <span role="menu" aria-label={label} style={{ width: MENU_WIDTH, right: -open.shift }} className={`absolute z-30 flex flex-col bg-ink p-1 shadow-lift ${open.up ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}>
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(null);
                onPick(k);
              }}
              className="flex h-11 cursor-pointer items-center gap-3 px-3 text-[15px] text-white hover:bg-brand-600 focus:bg-brand-600 focus:outline-none"
            >
              <Icon name={BLOCK[k].icon} className="h-4 w-4" />
              {t(BLOCK[k].label)}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}

/** A sheet in the browser's top layer. `side` slides in from the right and fills the screen on phones. */
export function Sheet({ label, side = false, onClose, className = "", children }: { label: string; side?: boolean; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Not a text field: on a phone that would open the keyboard.
    dialog.querySelector<HTMLElement>("[data-focus]")?.focus();
    // The page behind must not scroll along.
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = overflow;
      dialog.close();
    };
  }, []);
  const place = side
    ? "ml-auto mr-0 h-dvh max-h-dvh w-full max-w-full translate-none transition-[translate] duration-250 ease-out starting:translate-x-24 motion-reduce:transition-none"
    : "m-auto max-h-[92dvh] w-[calc(100vw-1.5rem)]";
  return (
    <dialog
      ref={ref}
      aria-label={label}
      data-scroll=""
      onCancel={(e) => {
        // Closing is the caller's decision; the browser must not do it on its own.
        e.preventDefault();
        if (e.target === e.currentTarget) onClose();
      }}
      // Some browsers close on a second Escape whatever we say. A dialog inside this one reports here too.
      onClose={(e) => e.target === e.currentTarget && !e.currentTarget.open && onClose()}
      // The dimmed page around the sheet counts as the sheet itself, and so does its scrollbar: only the place tells them apart.
      onPointerDown={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const outside = e.clientX < box.left || e.clientX >= box.right || e.clientY < box.top || e.clientY >= box.bottom;
        if (e.target === e.currentTarget && outside) onClose();
      }}
      className={`fixed inset-0 overflow-y-auto overscroll-contain bg-paper p-0 text-slate-950 backdrop:bg-ink/60 ${place} ${className}`}
    >
      {children}
    </dialog>
  );
}

export function AskDialog({ question, onAnswer }: { question: Question; onAnswer: (yes: boolean) => void }) {
  const { t } = useEnv();
  return (
    <Sheet label={question.title} onClose={() => onAnswer(false)} className="max-w-[30rem]">
      <div className="bg-white p-5 tb:p-7">
        <h2 className="jost text-[26px] normal-case">{question.title}</h2>
        {question.body ? <p className="mt-3 text-[16px]">{question.body}</p> : null}
        {question.points?.length ? (
          <ul className="mt-3 list-[square] space-y-1 pl-5 text-[16px] marker:text-brand-600">
            {question.points.map((p) => <li key={p}>{p}</li>)}
          </ul>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-2">
          {/* The first button gets the focus: the harmless one. */}
          <button type="button" onClick={() => onAnswer(false)} className="btn-light border-slate-300!">{t("builder.no")}</button>
          <button type="button" onClick={() => onAnswer(true)} className={question.danger ? "btn-gloss border-rose-700! bg-rose-700! hover:bg-rose-800!" : "btn-gloss"}>{question.yes}</button>
        </div>
      </div>
    </Sheet>
  );
}

export function ToastView({ say, onDone }: { say: Say | null; onDone: () => void }) {
  const { t } = useEnv();
  return (
    <div role="status">
      {say ? (
        <div className="pointer-events-auto flex max-w-[34rem] items-center gap-2 bg-ink py-1 pl-5 pr-1 text-[15px] text-white shadow-lift">
          <span className="py-2.5 leading-snug">{say.text}</span>
          {say.action ? (
            <button
              type="button"
              onClick={() => {
                say.action!.run();
                onDone();
              }}
              className="h-11 shrink-0 cursor-pointer px-4 font-semibold text-sky hover:bg-white/10"
            >
              {say.action.label}
            </button>
          ) : null}
          <button type="button" aria-label={t("builder.close")} onClick={onDone} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center text-white/70 hover:text-white">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

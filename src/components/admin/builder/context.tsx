"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import type { CategoryKey, LevelKey } from "@/lib/catalog-meta";
import { formatNumber } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { builderEn } from "@/lib/i18n/areas/builder.en";
import type { MediaLabels } from "@/server/admin/media-labels";
import type { BuilderState, BuilderStore } from "./store";
import type { Uploads } from "./uploads";

// Client component: it must not import src/lib/i18n. The server page passes translated labels.

export type BuilderKey = keyof typeof builderEn;
export type TextKey = BuilderKey | `category.${CategoryKey}` | `level.${LevelKey}`;
type Vars = Record<string, string | number>;
export type Question = { title: string; body?: string; points?: string[]; yes: string; danger?: boolean };
export type Say = { text: string; action?: { label: string; run: () => void } };

export type Env = {
  store: BuilderStore;
  uploads: Uploads;
  lang: Lang;
  media: MediaLabels;
  /** A text of the builder; `{name}` is filled from `vars`, numbers in the page's digits. */
  t: (key: TextKey, vars?: Vars) => string;
  /** The message for an error key of a server action. */
  error: (key: MessageKey) => string;
  num: (n: number) => string;
  toast: (say: Say) => void;
  ask: (question: Question) => Promise<boolean>;
};

const Context = createContext<Env | null>(null);
export const EnvProvider = Context.Provider;

export function useEnv(): Env {
  const env = useContext(Context);
  if (!env) throw new Error("outside the builder");
  return env;
}

/** A part of the store's state. `pick` must return the same object while that part did not change. */
export function useBuilder<T>(pick: (state: BuilderState) => T): T {
  const { store } = useEnv();
  const read = () => pick(store.state);
  return useSyncExternalStore(store.subscribe, read, read);
}

export function translator(labels: Record<string, string>, lang: Lang): Pick<Env, "t" | "error" | "num"> {
  const num = (n: number) => formatNumber(n, lang);
  return {
    num,
    t: (key, vars = {}) => labels[key]!.replace(/\{(\w+)\}/g, (_, name: string) => (typeof vars[name] === "number" ? num(vars[name]) : String(vars[name] ?? ""))),
    error: (key) => labels[key] ?? labels["error.generic"]!,
  };
}

/** Bangla and Arabic-Indic digits as well as ASCII ones; everything else is dropped. */
export function digitsOf(text: string, max: number): string {
  return text
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "")
    .slice(0, max);
}

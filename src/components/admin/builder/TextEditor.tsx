"use client";

import { useDeferredValue, useRef, useState } from "react";
import { LessonText } from "@/components/learn/LessonText";
import { Icon } from "@/components/ui/Icon";
import { FIELD } from "./bits";
import { useEnv, type BuilderKey } from "./context";
import { PickImage } from "./PickImage";
import { applyMark, continueLine, insertLine, type Edit, type Mark } from "./markup";

const MAX = 40_000;
const TOOLS: Array<{ mark: Mark; label: BuilderKey; sign: string }> = [
  { mark: "h", label: "builder.text.heading", sign: "H" },
  { mark: "bold", label: "builder.text.bold", sign: "B" },
  { mark: "ul", label: "builder.text.list", sign: "•" },
  { mark: "ol", label: "builder.text.numbers", sign: "1." },
  { mark: "key", label: "builder.text.key", sign: "!" },
  { mark: "prompt", label: "builder.text.prompt", sign: ">_" },
];

export function TextEditor({ lessonId, text }: { lessonId: string; text: string }) {
  const { store, t, num } = useEnv();
  const [value, setValue] = useState(() => (store.state.drafts[`${lessonId}/TEXT`]?.form as string | undefined) ?? text);
  const [view, setView] = useState<"write" | "look">("write");
  const [picking, setPicking] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const shown = useDeferredValue(value);

  const change = (next: string) => {
    setValue(next);
    store.edit(lessonId, "TEXT", next, { kind: "TEXT", data: next });
  };

  /** Changes the text the way typing does, so the browser's own undo keeps working. */
  const apply = (edit: Edit) => {
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(edit.from, edit.to);
    const done = edit.text === "" ? document.execCommand("delete") : document.execCommand("insertText", false, edit.text);
    if (!done && el.value.slice(edit.from, edit.to) !== edit.text) {
      el.setRangeText(edit.text, edit.from, edit.to);
      change(el.value);
    }
    el.setSelectionRange(...edit.select);
  };

  return (
    <div>
      <div className="mb-3 flex dt:hidden" role="group" aria-label={t("builder.text.view")}>
        {(["write", "look"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`h-11 cursor-pointer px-5 text-[16px] font-medium ${view === v ? "bg-ink text-white" : "bg-white text-slate-700"}`}>{t(v === "write" ? "builder.text.write" : "builder.text.look")}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 items-start gap-5 dt:grid-cols-2">
        <div className={view === "write" ? "" : "hidden dt:block"}>
          <div role="toolbar" aria-label={t("builder.text.tools")} className="sticky top-0 z-10 flex gap-px border border-b-0 border-slate-300 bg-white p-1 max-tb:overflow-x-auto max-tb:pr-12 tb:top-(--head) tb:flex-wrap">
            {TOOLS.map((x) => (
              <button
                key={x.mark}
                type="button"
                // Keeps the selection in the text.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => area.current && apply(applyMark(value, area.current.selectionStart, area.current.selectionEnd, x.mark, num))}
                className="flex h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap px-2 text-[15px] text-slate-700 hover:bg-brand-50 hover:text-brand-700"
              >
                <span aria-hidden="true" className="min-w-3 text-center font-mono text-[13px] font-semibold text-brand-600">{x.sign}</span>
                {t(x.label)}
              </button>
            ))}
            <button type="button" onClick={() => setPicking(true)} className="flex h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap px-2 text-[15px] text-slate-700 hover:bg-brand-50 hover:text-brand-700">
              <Icon name="image" className="h-4 w-4 text-brand-600" />
              {t("builder.text.picture")}
            </button>
          </div>
          <textarea
            ref={area}
            value={value}
            maxLength={MAX}
            aria-label={t("builder.block.text")}
            placeholder={t("builder.text.placeholder")}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              const el = e.currentTarget;
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || el.selectionStart !== el.selectionEnd) return;
              const edit = continueLine(value, el.selectionStart, num);
              if (!edit) return;
              e.preventDefault();
              apply(edit);
            }}
            className={`${FIELD} min-h-[24rem] resize-y text-[17px]! leading-[1.7] [field-sizing:content]`}
          />
          <p className="mt-2 text-[15px] text-slate-600">{t("builder.text.hint")}</p>
        </div>
        <div className={`bg-white p-5 tb:p-7 ${view === "look" ? "" : "hidden dt:block"}`}>
          <p className="label mb-4 text-slate-500">{t("builder.text.lookLabel")}</p>
          {shown.trim() ? <LessonText source={shown} promptLabel={t("builder.text.promptLabel")} /> : <p className="text-[16px] text-slate-500">{t("builder.text.empty")}</p>}
        </div>
      </div>
      {picking ? (
        <PickImage
          onClose={() => setPicking(false)}
          onPick={(item) => {
            setPicking(false);
            const alt = (item.altText || item.title).replace(/[[\]\n]/g, " ").trim();
            requestAnimationFrame(() => area.current && apply(insertLine(value, area.current.selectionEnd, `![${alt}](${item.url})`)));
          }}
        />
      ) : null}
    </div>
  );
}

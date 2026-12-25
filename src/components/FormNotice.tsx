import type { ReactNode, Ref } from "react";
import { Icon } from "@/components/ui/Icon";

const TONES = {
  error: { role: "alert", icon: "close", box: "border-red-700 bg-red-50 text-red-900", mark: "text-red-700" },
  done: { role: "status", icon: "check", box: "border-brand-600 bg-brand-50 text-slate-950", mark: "text-brand-600" },
  info: { role: undefined, icon: "mail", box: "border-brand-600 bg-brand-50 text-slate-950", mark: "text-brand-600" },
} as const;

/** What the page has to say about a form: an error, a success or a plain remark. It can take the focus. */
export function FormNotice({ tone, title, children, ref }: { tone: keyof typeof TONES; title?: string; children: ReactNode; ref?: Ref<HTMLDivElement> }) {
  const look = TONES[tone];
  return (
    <div ref={ref} role={look.role} tabIndex={-1} className={`flex gap-3 border-l-4 p-4 text-[16px] leading-[1.55] outline-none ${look.box}`}>
      <Icon name={look.icon} className={`mt-0.5 h-5 w-5 ${look.mark}`} />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-medium">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}

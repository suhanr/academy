import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";

type Params = Record<string, string | undefined>;
export function hrefWith(path: string, params: Params): string {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
  return q.size > 0 ? `${path}?${q}` : path;
}

/** `?q=` and `?page=` as the list queries want them; anything odd becomes the first page. */
export function readList(params: { [key: string]: string | string[] | undefined }): { q: string; page: number } {
  const page = Number(params.page);
  return { q: typeof params.q === "string" ? params.q.trim().slice(0, 100) : "", page: Number.isInteger(page) && page > 0 && page < 100_000 ? page : 1 };
}

/** A plain GET search form, so the address can be kept and shared. `keep` are the other filters. */
export async function SearchBox({ path, q, label, keep = {} }: { path: string; q: string; label: string; keep?: Params }) {
  const t = getT(await getLang());
  return (
    <form action={path} role="search" className="flex w-full max-w-xl">
      {Object.entries(keep).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <input type="search" name="q" defaultValue={q} aria-label={label} placeholder={label} className="h-12 min-w-0 flex-1 border border-r-0 border-slate-300 bg-white px-4 text-[17px] placeholder:text-slate-500 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand-600/30" />
      <button type="submit" className="flex h-12 cursor-pointer items-center gap-2 bg-ink px-4 text-[16px] font-medium text-white transition-colors hover:bg-slate-800">
        <Icon name="search" className="h-4 w-4" />
        <span className="max-[420px]:sr-only">{t("portal2.list.search")}</span>
      </button>
    </form>
  );
}

/** Square filter links in one row; the chosen one is dark. */
export function FilterLinks({ label, items }: { label: string; items: { label: string; href: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((f) => (
        <Link key={f.href} href={f.href} aria-current={f.active ? "true" : undefined} className={`flex min-h-11 items-center px-4 text-[16px] transition-colors ${f.active ? "bg-ink text-white" : "bg-white text-slate-950 hover:bg-slate-200"}`}>
          {f.label}
        </Link>
      ))}
    </nav>
  );
}

/** "Page 2 of 5" with links to the pages beside it; nothing when everything fits on one page. */
export async function Pager({ path, page, total, size, keep = {} }: { path: string; page: number; total: number; size: number; keep?: Params }) {
  const lang = await getLang();
  const t = getT(lang);
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages === 1 && page === 1) return null;
  const go = (to: number, text: string) =>
    to >= 1 && to <= pages ? (
      <Link href={hrefWith(path, { ...keep, page: to > 1 ? String(to) : undefined })} className="flex min-h-11 items-center bg-white px-4 text-[16px] font-medium transition-colors hover:bg-slate-200">
        {text}
      </Link>
    ) : null;
  return (
    <nav aria-label={t("portal2.list.pages")} className="flex flex-wrap items-center gap-3">
      {go(page - 1, t("portal2.list.newer"))}
      <p className="text-[16px] text-slate-700">{t("portal2.list.page").replace("{a}", formatNumber(page, lang)).replace("{b}", formatNumber(pages, lang))}</p>
      {go(page + 1, t("portal2.list.older"))}
    </nav>
  );
}

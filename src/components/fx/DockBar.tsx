"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type DockLink = { href: string; label: string };

// Pages that get the dock: the public site only, never the account, learning or admin areas.
const PUBLIC = ["/", "/about", "/courses", "/faq", "/live", "/terms", "/privacy", "/refund", "/verify"];

/**
 * A floating glass bar at the bottom of the screen (tablets and up). The link for the section you
 * are in lights up; it slides down out of the way when you reach the footer.
 */
export function DockBar({ links, loginLabel, ctaLabel, ctaHref, brand }: { links: DockLink[]; loginLabel: string; ctaLabel: string; ctaHref: string; brand: string }) {
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  const [away, setAway] = useState(true); // tucked out of the way: over the home hero, or at the footer
  const show = PUBLIC.some((p) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`)));

  useEffect(() => {
    if (!show) return;
    const onScroll = () => {
      const atEnd = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 160;
      const overHero = pathname === "/" && window.scrollY < window.innerHeight * 0.7; // the hero has its own wordmark down there
      setAway(atEnd || overHero);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [show, pathname]);

  // On the home page the in-page links follow the section in view.
  useEffect(() => {
    if (!show || pathname !== "/") return;
    const ids = links.map((l) => l.href.split("#")[1]).filter(Boolean) as string[];
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setHash(`#${e.target.id}`);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [show, pathname, links]);

  if (!show) return null;
  const active = (href: string) => (href.includes("#") ? pathname === "/" && !!hash && href.endsWith(hash) : pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)));

  return (
    <div className={`dock no-print fixed inset-x-0 bottom-5 z-40 hidden justify-center px-4 tb:flex ${away ? "dock-out" : ""}`}>
      <nav aria-label="Dock" className="dock-bar flex items-center gap-1 rounded-[14px] p-1.5 pl-1.5">
        <Link href="/" aria-label={brand} className="flex h-10 items-center gap-2.5 rounded-[10px] bg-white/10 px-3.5 text-[15px] font-medium text-white transition-colors hover:bg-white/20">
          <span aria-hidden="true" className="font-[family-name:var(--font-display)] text-xl leading-none">\</span>
          <span className="hidden dt:inline">{brand}</span>
        </Link>
        <ul className="mx-1 flex items-center">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={active(l.href) ? "true" : undefined} className={`dock-link ${active(l.href) ? "is-active" : ""}`}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/login" className="dock-link ml-1 hidden dt:inline-flex">
          {loginLabel}
        </Link>
        <Link href={ctaHref} className="dock-cta">
          <span aria-hidden="true" className="dock-plus" />
          {ctaLabel}
        </Link>
      </nav>
    </div>
  );
}

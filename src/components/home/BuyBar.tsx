"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * On phones the price and the button stay within thumb reach, but only while the page's own
 * buttons (the elements named in `hideNear`) are out of sight, so there is never the same button twice.
 */
export function BuyBar({ price, label, href, hideNear }: { price: string; label: string; href: string; hideNear: string[] }) {
  const [show, setShow] = useState(false);
  const targets = hideNear.join(",");
  useEffect(() => {
    const inView = new Set<Element>();
    const watch = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)));
      setShow(inView.size === 0);
    });
    document.querySelectorAll(targets).forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [targets]);
  return (
    <div
      data-buy-bar={show ? "on" : "off"}
      inert={!show}
      className={`no-print fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-white/15 bg-ink px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-white transition-transform duration-300 dt:hidden ${show ? "" : "translate-y-full"}`}
    >
      <p className="jost whitespace-nowrap text-[26px] leading-none!">{price}</p>
      <Link href={href} className="btn-light h-12 flex-1">
        {label}
      </Link>
    </div>
  );
}

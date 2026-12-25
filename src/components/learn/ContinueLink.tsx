"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Icon } from "@/components/ui/Icon";

/** To the course's current lesson, from a page that is not told which course it is in. */
export function ContinueLink({ label }: { label: string }) {
  const { slug } = useParams<{ slug: string }>();
  return (
    <Link href={`/learn/${slug}`} prefetch={false} className="btn-gloss mt-8 h-[52px]">
      {label}
      <Icon name="arrowRight" className="h-4 w-4" />
    </Link>
  );
}

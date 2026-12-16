import type { Metadata } from "next";
import { InfoPageView } from "@/components/InfoPageView";
import { PAGES } from "@/content/pages";
import { getLang } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: PAGES.refund[await getLang()].title };
}

export default async function Page() {
  return <InfoPageView page={PAGES.refund[await getLang()]} />;
}

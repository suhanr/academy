import { onlyOn } from "@/server/site/mode";

/** Part of the video academy: on the live site this address leads on. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await onlyOn("full", "/admission");
  return children;
}

import { onlyOn } from "@/server/site/mode";

/** Part of the admin of the video academy. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await onlyOn("full", "/admin");
  return children;
}

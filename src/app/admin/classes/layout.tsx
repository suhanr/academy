import { onlyOn } from "@/server/site/mode";

/** Part of the admin of the live classes. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await onlyOn("live", "/admin");
  return children;
}

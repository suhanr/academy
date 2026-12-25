import { InfoPageView, infoPageMeta } from "@/components/InfoPageView";

export const generateMetadata = () => infoPageMeta("privacy");

export default function Page() {
  return <InfoPageView page="privacy" />;
}

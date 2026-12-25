import { InfoPageView, infoPageMeta } from "@/components/InfoPageView";

export const generateMetadata = () => infoPageMeta("terms");

export default function Page() {
  return <InfoPageView page="terms" />;
}

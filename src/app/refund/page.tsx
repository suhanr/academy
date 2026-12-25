import { InfoPageView, infoPageMeta } from "@/components/InfoPageView";

export const generateMetadata = () => infoPageMeta("refund");

export default function Page() {
  return <InfoPageView page="refund" />;
}

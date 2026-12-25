import { InfoPageView, infoPageMeta } from "@/components/InfoPageView";

export const generateMetadata = () => infoPageMeta("about");

export default function Page() {
  return <InfoPageView page="about" />;
}

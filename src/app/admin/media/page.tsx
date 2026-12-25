import type { Metadata } from "next";
import { MediaLibrary } from "@/components/admin/MediaLibrary";
import { PageHead } from "@/components/portal/Shell";
import { getLang, getT } from "@/lib/i18n";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listMedia } from "@/server/media/service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.media.title") };
}

export default async function AdminMediaPage() {
  await requireAdminPage();
  const t = getT(await getLang());
  const items = await listMedia();
  return (
    <main className="space-y-6">
      <PageHead title={t("admin.media.title")} intro={t("admin.media.intro")} />
      <MediaLibrary labels={mediaLabels(t)} initialItems={items} />
    </main>
  );
}

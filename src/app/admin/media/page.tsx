import { MediaLibrary } from "@/components/admin/MediaLibrary";
import { getLang, getT } from "@/lib/i18n";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listMedia } from "@/server/media/service";

export default async function AdminMediaPage() {
  await requireAdminPage();
  const t = getT(await getLang());
  const items = await listMedia();
  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl">{t("admin.media.title")}</h1>
        <p className="mt-2 max-w-2xl text-slate-700">{t("admin.media.intro")}</p>
      </div>
      <MediaLibrary labels={mediaLabels(t)} initialItems={items} />
    </main>
  );
}

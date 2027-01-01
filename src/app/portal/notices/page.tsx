import type { Metadata } from "next";
import { LinkText } from "@/components/classes/LinkText";
import { Empty, PageHead } from "@/components/portal/Shell";
import { formatDateTime } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { getPortal } from "@/server/classes/student";
import { listNoticesForStudent } from "@/server/portal/notices";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.nav.notices") };
}

export default async function NoticesPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const { slot } = await getPortal(user.id);
  const notices = slot ? await listNoticesForStudent(user.id, 100, slot.courseId) : [];
  return (
    <main className="space-y-5">
      <PageHead title={t("class.nav.notices")} />
      {notices.length === 0 ? <Empty>{t("class.noNotices")}</Empty> : null}
      <ul className="space-y-4">
        {notices.map((x) => (
          <li key={x.id} className="bg-white p-5 tb:p-6">
            <p className="text-[15px] text-slate-600">
              {t(`portal.kind.${x.kind}` as MessageKey)}, {formatDateTime(x.publishedAt, lang)}
            </p>
            <h2 className="mt-1 break-words text-[22px] leading-snug">{x.title}</h2>
            {x.body ? <LinkText text={x.body} className="mt-2 max-w-3xl text-[17px] leading-relaxed text-slate-800" /> : null}
          </li>
        ))}
      </ul>
    </main>
  );
}

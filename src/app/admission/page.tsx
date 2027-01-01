import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { SlotPicker } from "@/components/classes/SlotPicker";
import { ContactLines } from "@/components/ContactLines";
import { FormField } from "@/components/FormField";
import { PageHead } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { db } from "@/lib/db";
import { fill } from "@/lib/fill";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { sitePageMeta } from "@/lib/site-meta";
import { getCurrentUser } from "@/server/auth/guards";
import { getPublishedLiveCourse } from "@/server/classes/course";
import { classFormErrors } from "@/server/classes/form-messages";
import { admitAction } from "@/server/classes/public-actions";
import { listOpenSlots } from "@/server/classes/slots";
import { getPortal } from "@/server/classes/student";
import { getContact } from "@/server/settings/contact";
import { onlyOn } from "@/server/site/mode";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = getT(await getLang());
  return sitePageMeta({ title: t("class.admit.title"), description: t("class.admit.lead"), path: "/admission" });
}

export default async function AdmissionPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await onlyOn("live", "/register");
  const user = await getCurrentUser();
  if (user) {
    const portal = await getPortal(user.id);
    if (portal.slot || portal.order) redirect("/portal");
  }
  const lang = await getLang();
  const t = getT(lang);
  const [course, contact, query] = await Promise.all([getPublishedLiveCourse(), getContact(), searchParams]);
  const slots = course ? await listOpenSlots(course.id) : [];
  // A link to a slot that has filled up since chooses nothing.
  const wanted = slots.find((s) => s.id === query.slot && s.seatsLeft > 0)?.id;
  const phone = user ? ((await db.user.findUnique({ where: { id: user.id }, select: { phone: true } }))?.phone ?? "") : "";
  const loginHref = `/login?next=${encodeURIComponent(wanted ? `/admission?slot=${encodeURIComponent(wanted)}` : "/admission")}`;
  const step = (n: number, key: MessageKey) => (
    <h2 className="flex items-baseline gap-3 text-[24px] font-medium leading-snug">
      <span aria-hidden="true" className="label text-brand-600">{formatNumber(n, lang)}</span>
      {t(key)}
    </h2>
  );

  return (
    <main className="bg-paper text-slate-950">
      <PageHead crumb={t("class.admit.label")} title={t("class.admit.title")} lead={t("class.admit.lead")} />
      <div className="grid gap-8 px-page pb-24 pt-10 dt:grid-cols-[7fr_4fr] dt:gap-14 dt:pt-16">
        <div className="bg-white p-6 tb:p-9">
          {!course || slots.every((s) => s.seatsLeft === 0) ? (
            <div className="space-y-4 text-[18px] leading-relaxed">
              <h2 className="text-[24px] font-medium">{t("class.admit.closedTitle")}</h2>
              <p>{t("class.admit.closedBody")}</p>
              <ContactLines contact={contact} t={t} />
            </div>
          ) : (
            <AuthForm action={admitAction} submitLabel={t("class.admit.submit")} pendingLabel={t("auth.pleaseWait")} errors={classFormErrors(t)}>
              <section className="space-y-4">
                {step(1, "class.admit.slot")}
                <SlotPicker slots={slots} chosen={wanted} lang={lang} t={t} />
              </section>
              <section className="space-y-6 pt-4">
                {step(2, "class.admit.you")}
                {user ? (
                  <p className="text-[17px] text-slate-700">{fill(t("class.admit.as"), { name: user.name, email: user.email })}</p>
                ) : (
                  <p className="text-[16px] text-slate-700">
                    {t("class.admit.have")}{" "}
                    <Link href={loginHref} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline underline-offset-4">{t("public.auth.tabLogin")}</Link>
                  </p>
                )}
                {user ? null : <FormField id="name" name="name" label={t("auth.name")} autoComplete="name" maxLength={100} />}
                <FormField id="phone" name="phone" label={t("class.admit.phone")} autoComplete="tel" maxLength={25} hint={t("class.admit.phoneHint")} defaultValue={phone} />
                {user ? null : (
                  <>
                    <FormField id="email" name="email" type="email" label={t("auth.email")} autoComplete="email" maxLength={254} />
                    <FormField id="password" name="password" type="password" label={t("class.admit.password")} autoComplete="new-password" maxLength={1024} hint={t("auth.passwordHint")} reveal={{ show: t("public.auth.show"), hide: t("public.auth.hide") }} />
                    <div className="grid gap-6 tb:grid-cols-2">
                      <FormField id="occupation" name="occupation" label={t("class.admit.occupation")} maxLength={100} required={false} />
                      <FormField id="district" name="district" label={t("class.admit.district")} maxLength={60} required={false} />
                    </div>
                  </>
                )}
              </section>
            </AuthForm>
          )}
        </div>
        {course ? (
          <aside className="self-start bg-ink p-6 text-white tb:p-8 dt:sticky dt:top-24">
            <p className="label text-sky">{t("class.admit.label")}</p>
            <h2 className="jost mt-3 text-[30px] leading-[1.25]!">{course.title}</h2>
            <p className="jost mt-6 text-[48px] leading-none!">{course.priceBdt > 0 ? formatBdt(course.priceBdt, lang) : t("home.tuition.free")}</p>
            {course.priceBdt > 0 ? <p className="mt-2 text-[16px] text-white/75">{t("class.fee.once")}</p> : null}
            <ol className="mt-7 border-b border-white/15 text-[17px] leading-snug">
              {(course.priceBdt > 0 ? (["class.admit.next1", "class.admit.next2", "class.admit.next3"] as const) : (["class.admit.next1", "class.admit.next3"] as const)).map((key) => (
                <li key={key} className="flex gap-3 border-t border-white/15 py-3.5">
                  <Icon name="check" className="mt-0.5 h-4 w-4 text-sky" />
                  {t(key)}
                </li>
              ))}
            </ol>
          </aside>
        ) : null}
      </div>
    </main>
  );
}

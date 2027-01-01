import type { MessageKey } from "@/lib/i18n";
import type { Contact } from "@/server/settings/contact";

const link = "break-words font-medium underline underline-offset-4";

/** The academy's phone and email as links, and nothing at all until the owner has filled them in. */
export function ContactLines({ contact, t, className = "" }: { contact: Contact; t: (key: MessageKey) => string; className?: string }) {
  if (!contact.phone && !contact.email) return null;
  return (
    <p className={`flex flex-wrap gap-x-6 gap-y-1 ${className}`}>
      {contact.phone ? (
        <span className="inline-flex min-h-11 items-center gap-2">
          {t("public.contact.phone")}
          <a href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`} className={link}>{contact.phone}</a>
        </span>
      ) : null}
      {contact.email ? (
        <span className="inline-flex min-h-11 min-w-0 items-center gap-2">
          {t("public.contact.email")}
          <a href={`mailto:${contact.email}`} className={`${link} min-w-0`}>{contact.email}</a>
        </span>
      ) : null}
      {contact.email ? (
        <span className="w-full">{t("public.contact.quick")}</span>
      ) : null}
    </p>
  );
}

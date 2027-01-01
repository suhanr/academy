import type { Lang, MessageKey } from "@/lib/i18n";
import photo from "./trainer.jpg";

/**
 * What the course form has no field for: the trainer's short name, own links and a portrait for as
 * long as none is uploaded. Shown only while the course names this trainer.
 */
export const TRAINER = {
  name: "সোহানুর রহমান",
  nick: { bn: "সোহান", en: "Sohan" } satisfies Record<Lang, string>,
  website: "https://suhanurrahman.com",
  facebook: "https://www.facebook.com/suhan.alt/",
  photo: photo.src,
  /** What they have built and run themselves. */
  built: [
    { name: "PostPilot AI", href: "https://social.suhanurrahman.com/", about: "class.trainer.postpilot" },
    { name: "LinkPilot AI", href: "https://linkedin.suhanurrahman.com/", about: "class.trainer.linkpilot" },
    { name: "FileDeck", href: "https://filedeck.live", about: "class.trainer.filedeck" },
    { name: "Nexus ERP", href: "https://nexus.suhanurrahman.com", about: "class.trainer.nexus" },
  ] satisfies { name: string; href: string; about: MessageKey }[],
};

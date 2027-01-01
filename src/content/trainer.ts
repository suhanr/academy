import type { Lang } from "@/lib/i18n";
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
};

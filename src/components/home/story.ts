/** Words without the light markup of the copy: {braces} stress a phrase, "\n" breaks a line. */
export const plainText = (text: string) => text.replace(/[{}]/g, "").replace(/\s*\n\s*/g, " ");

/**
 * The owner's opening words, cut into sentences. The first two and the last one (it points to the
 * video) are told while scrolling the hero; the ones between are read a little lower on the page.
 */
export function splitLead(lead: string): { hero: string[]; rest: string } {
  // A sentence ends at । . ? or ! (a closing brace or quote may follow).
  const all = lead
    .split(/(?<=[।.?!]\}?["”']?)\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (all.length <= 3) return { hero: all, rest: "" };
  return { hero: [all[0], all[1], all[all.length - 1]], rest: plainText(all.slice(2, -1).join(" ")) };
}

export function sentenceSize(text: string): string {
  const len = plainText(text).length;
  if (len < 70) return "text-[26px] leading-[1.5] tb:text-[34px] dt:text-[46px]";
  if (len < 130) return "text-[22px] leading-[1.6] tb:text-[30px] dt:text-[40px]";
  return "text-[19px] leading-[1.65] tb:text-[27px] dt:text-[34px]";
}

/** A course title may be two words or two lines: long ones are set smaller so they stay in the first screen. */
export function titleSize(title: string): string {
  if (title.length <= 24) return "text-[48px] tb:text-[76px] dt:text-[92px]";
  if (title.length <= 48) return "text-[38px] tb:text-[56px] dt:text-[64px]";
  return "text-[30px] tb:text-[44px] dt:text-[50px]";
}

/** The academy's own course: only here do the pages use the words written for it (`public.sense.*`). */
export const isSignature = (slug: string) => slug === "commonsense-ai";

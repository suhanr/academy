// The small markup of a lesson's reading text. Plain text typed by the trainer already works:
// blank lines separate paragraphs. On top of that:
//   ## Title        a heading
//   - item          a bullet list        1. item   a numbered list
//   > sentence      the key idea, set apart
//   | line          an example prompt, in its own box (several lines join)
//   **word**        bold
//   ![alt](/media/<id>)   a picture from the media library

export type Inline = { text: string; bold: boolean };
export type TextNode =
  | { type: "h" | "p" | "key"; text: Inline[] }
  | { type: "ul"; items: Inline[][] }
  /** `start` is the number typed before the first item: steps may be apart, with text in between. */
  | { type: "ol"; items: Inline[][]; start: number }
  | { type: "prompt"; text: string }
  | { type: "image"; src: string; alt: string };

const IMAGE = /^!\[([^\]]{0,300})\]\((\/media\/[a-z0-9]{20,40}(?:\?v=\d{1,16})?)\)$/;

export function parseInline(text: string): Inline[] {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter((s) => s !== "")
    .map((s) => (/^\*\*[^*]+\*\*$/.test(s) ? { text: s.slice(2, -2), bold: true } : { text: s, bold: false }));
}

const firstNumber = (line: string) => parseInt(line.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)), 10);

type Kind = "h" | "ul" | "ol" | "key" | "prompt" | "image" | "p";
function kindOf(line: string): Kind {
  if (line.startsWith("## ")) return "h";
  if (/^[-•] /.test(line)) return "ul";
  if (/^[0-9০-৯]{1,2}[.।)] /.test(line)) return "ol";
  if (line.startsWith("> ")) return "key";
  if (line === "|" || line.startsWith("| ")) return "prompt";
  if (IMAGE.test(line)) return "image";
  return "p";
}

export function parseLessonText(source: string): TextNode[] {
  const out: TextNode[] = [];
  let kind: Kind | null = null;
  let lines: string[] = [];
  const flush = () => {
    if (!kind || lines.length === 0) return;
    if (kind === "ul" || kind === "ol") {
      const items = lines.map((l) => parseInline(l.replace(/^([-•]|[0-9০-৯]{1,2}[.।)]) /, "")));
      out.push(kind === "ul" ? { type: "ul", items } : { type: "ol", items, start: firstNumber(lines[0]!) });
    }
    else if (kind === "prompt") out.push({ type: "prompt", text: lines.map((l) => l.slice(2)).join("\n") });
    else if (kind === "key") out.push({ type: "key", text: parseInline(lines.map((l) => l.slice(2)).join(" ")) });
    else if (kind === "h") for (const l of lines) out.push({ type: "h", text: parseInline(l.slice(3)) });
    else if (kind === "image") for (const l of lines) { const m = IMAGE.exec(l)!; out.push({ type: "image", alt: m[1]!, src: m[2]! }); }
    else out.push({ type: "p", text: parseInline(lines.join("\n")) });
    lines = [];
  };
  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line === "") {
      flush();
      kind = null;
      continue;
    }
    const k = kindOf(line);
    if (k !== kind) flush();
    kind = k;
    lines.push(line);
  }
  flush();
  return out;
}

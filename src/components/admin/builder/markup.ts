// What the buttons above the lesson text do to the markup of src/lib/lesson-text.ts. Pure, so it
// can be tested without a page.

export type Mark = "h" | "ul" | "ol" | "key" | "prompt" | "bold";
/** Replace `from`..`to` by `text`, then select `select[0]`..`select[1]`. */
export type Edit = { from: number; to: number; text: string; select: [number, number] };

const PREFIX: Record<Exclude<Mark, "bold" | "ol">, string> = { h: "## ", ul: "- ", key: "> ", prompt: "| " };
const ANY = /^(## |[-•] |> |\| |[0-9০-৯]{1,2}[.।)] )/;

export function applyMark(value: string, start: number, end: number, mark: Mark, digits: (n: number) => string = String): Edit {
  if (mark === "bold") return bold(value, start, end);
  // Whole lines, whatever part of them is selected.
  const from = value.lastIndexOf("\n", start - 1) + 1;
  const stop = value.indexOf("\n", end > start && value[end - 1] === "\n" ? end - 1 : end);
  const to = stop < 0 ? value.length : stop;
  const lines = value.slice(from, to).split("\n");
  const has = (l: string) => (mark === "ol" ? /^[0-9০-৯]{1,2}[.।)] /.test(l) : l.startsWith(PREFIX[mark]));
  const off = lines.every((l) => l.trim() === "" || has(l)) && lines.some(has);
  let n = 0;
  const next = lines.map((l) => {
    const bare = l.replace(ANY, "");
    if (off || (bare === "" && lines.length > 1)) return bare;
    return (mark === "ol" ? `${digits((n += 1))}. ` : PREFIX[mark]) + bare;
  });
  const text = next.join("\n");
  const one = lines.length === 1;
  return { from, to, text, select: one ? [from + text.length, from + text.length] : [from, from + text.length] };
}

function bold(value: string, start: number, end: number): Edit {
  const picked = value.slice(start, end);
  const text = picked.trim();
  if (value.slice(start - 2, start) === "**" && value.slice(end, end + 2) === "**") {
    return { from: start - 2, to: end + 2, text: picked, select: [start - 2, end - 2] };
  }
  // The markup knows bold only inside one line, and only right next to the words.
  if (text.includes("\n")) return { from: start, to: end, text: picked, select: [start, end] };
  const lead = picked.indexOf(text);
  const from = start + Math.max(0, lead);
  return { from, to: from + text.length, text: `**${text}**`, select: [from + 2, from + 2 + text.length] };
}

/** A line of its own at the cursor, for pictures. */
export function insertLine(value: string, at: number, line: string): Edit {
  const before = value.slice(0, at);
  const after = value.slice(at);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const tail = after === "" || after.startsWith("\n") ? "\n" : "\n\n";
  const text = lead + line + tail;
  return { from: at, to: at, text, select: [at + text.length, at + text.length] };
}

/** Enter inside a list, a key idea or a prompt goes on with the same mark; on an empty one it ends it. */
export function continueLine(value: string, at: number, digits: (n: number) => string = String): Edit | null {
  const from = value.lastIndexOf("\n", at - 1) + 1;
  const mark = ANY.exec(value.slice(from, at))?.[0];
  if (!mark || mark === "## ") return null;
  if (value.slice(from, at) === mark) return { from, to: at, text: "", select: [from, from] };
  const number = /^([0-9০-৯]{1,2})/.exec(mark)?.[1];
  const next = number ? mark.replace(number, digits(Number(number.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))) + 1)) : mark;
  return { from: at, to: at, text: `\n${next}`, select: [at + 1 + next.length, at + 1 + next.length] };
}

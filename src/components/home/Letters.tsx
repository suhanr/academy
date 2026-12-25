import { Fragment } from "react";
import { plainText } from "@/components/home/story";
import type { Lang } from "@/lib/i18n";

// Copy with light markup: "\n" starts a new line, {braces} mark the words to stress.
type Word = { w: string; em: boolean; tail?: string };
function toLines(text: string): Word[][] {
  return text.split("\n").map((line) => {
    const words: Word[] = [];
    line.split(/(\{[^}]*\})/).forEach((part) => {
      const em = part.startsWith("{") && part.endsWith("}");
      const text = em ? part.slice(1, -1) : part;
      // Punctuation right after a stressed word ("{…},") stays glued to it: no space, no line break.
      const m = !em && words.length > 0 ? /^([,.;:!?।]+)/.exec(text) : null;
      if (m) words[words.length - 1].tail = m[1];
      (m ? text.slice(m[1].length) : text).split(/\s+/).filter(Boolean).forEach((w) => words.push({ w, em }));
    });
    return words;
  });
}

/**
 * The hero headline arrives letter by letter out of a blur. Bangla goes word by word, because
 * splitting it into code points would pull its conjuncts and vowel signs apart.
 */
export function Letters({ text, lang, className }: { text: string; lang: Lang; className: string }) {
  let i = 0;
  let wi = 0;
  return (
    <h1 className={className} aria-label={plainText(text)}>
      {toLines(text).map((words, li) => (
        <span key={li} aria-hidden="true" className={`block ${lang === "bn" ? "whitespace-nowrap" : ""}`}>
          {words.map(({ w, em, tail }, k) => {
            const n = wi++;
            const joined = em && words[k + 1]?.em; // keep the underline unbroken between two stressed words
            return (
              <Fragment key={k}>
                <span className="whitespace-nowrap">
                <span className={`inline-block whitespace-nowrap ${em ? "em-line font-bold" : ""}`}>
                  {lang === "bn" ? (
                    <span className="letter" style={{ animationDelay: `${0.1 + n * 0.09}s` }}>
                      {w}
                      {joined ? "\u00a0" : null}
                    </span>
                  ) : (
                    <>
                      {[...w].map((ch, ci) => (
                        <span key={ci} className="letter" style={{ animationDelay: `${0.1 + i++ * 0.025}s` }}>
                          {ch}
                        </span>
                      ))}
                      {joined ? "\u00a0" : null}
                    </>
                  )}
                </span>
                {tail ? <span className="letter">{tail}</span> : null}
                </span>
                {k < words.length - 1 && !joined ? " " : null}
              </Fragment>
            );
          })}
        </span>
      ))}
    </h1>
  );
}

/** Splits a paragraph into word spans for the scroll-linked line-by-line reveal. */
export function RevealWords({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <p className={`reveal-words ${className}`}>
      {words.map((w, i) => (
        <span key={i}>{w} </span>
      ))}
    </p>
  );
}

/** Plain text written by the owner, with its web addresses as links. Everything else stays text. */
export function LinkText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-line break-words ${className}`}>
      {text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)।])/g).map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline underline-offset-4">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}

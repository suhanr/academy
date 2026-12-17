/** The Academy mark: a backslash in a grey square, the same mark the site header uses. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <rect width="40" height="40" fill="#727272" />
      <path d="M15 9 25 31" stroke="#fff" strokeWidth="2.6" strokeLinecap="square" />
    </svg>
  );
}

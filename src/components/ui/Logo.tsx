/** The Academy mark: a backslash cut through a blue square, read as a cursor leaning into a prompt. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="4" fill="#0d6adc" />
      <path d="M13 9 27 31" stroke="#fff" strokeWidth="3.2" strokeLinecap="square" />
      <rect x="29" y="27" width="5" height="4" fill="#fff" />
    </svg>
  );
}

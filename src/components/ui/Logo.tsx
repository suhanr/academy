/** The Academy mark: an open book under a graduation cap, on an indigo tile. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#logo-g)" />
      <path d="M20 9 7.5 15 20 21l12.5-6L20 9Z" fill="#fff" />
      <path d="M12.5 19v5.200c0 2 3.4 4.3 7.5 4.300s7.5-2.3 7.5-4.300V19L20 22.5 12.5 19Z" fill="#fff" fillOpacity="0.85" />
      <path d="M32.5 15.500V23" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

// Small inline icon set (24x24, 2px strokes, Lucide-style shapes). Decorative by default:
// pass `label` to make an icon meaningful to screen readers.

const PATHS = {
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.3-4.3",
  play: "M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5Z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2",
  book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16ZM4 21.5A2.5 2.5 0 0 1 6.5 19H20",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5",
  users: "M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20m13-16.9a4 4 0 0 1 0 7.8M21 20v-1.5a4 4 0 0 0-3-3.9M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  video: "m16 10 5-3v10l-5-3M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z",
  quiz: "M9 12.5 11 14.5l4-4.5M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1Zm7 2h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2",
  calendar: "M8 2v4m8-4v4M3.5 9h17M5 4.5h14A1.5 1.5 0 0 1 20.5 6v13A1.5 1.5 0 0 1 19 20.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5Z",
  award: "M12 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm-3.2-.6L7 22l5-3 5 3-1.8-8.6",
  shield: "M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6l-8-3Zm-3 9 2.2 2.2L15.5 10",
  lock: "M6 11V8a6 6 0 0 1 12 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M6 6l12 12M18 6 6 18",
  chevronDown: "m6 9 6 6 6-6",
  chevronRight: "m9 6 6 6-6 6",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z",
  user: "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9a8 8 0 0 1 16 0",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9",
  dashboard: "M4 4h7v9H4V4Zm9 0h7v5h-7V4ZM4 15h7v5H4v-5Zm9-4h7v9h-7v-9Z",
  arrowRight: "M5 12h14m-6-6 6 6-6 6",
  arrowLeft: "M19 12H5m6-6-6 6 6 6",
  star: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.500l6.1-.9L12 3Z",
  tech: "m8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14",
  business: "M3 7h18v13H3V7Zm5 0V4.500A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.500V7M3 13h18",
  design: "M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2.2-.4-1.2.2-2.3 1.5-2.300H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3ZM7.5 12h.01M9.5 8h.01M14 7.500h.01",
  language: "M4 5h9M8.5 3v2m-3 0c.4 3.2 2.5 6 5 7.500m2-7.500c-.4 3.2-2.5 6-5 7.500M13 21l4-10 4 10m-1.5-4h-5",
  career: "M5 15c-1 3-1.5 5-1.5 5s2-.5 5-1.500M14 4s4.5-.5 6 .5.5 6 .5 6l-7 7-5-5 5.5-8.500ZM9.5 14.500l-2-2",
  skills: "m12 3 1.8 5.200L19 10l-5.2 1.800L12 17l-1.8-5.200L5 10l5.2-1.800L12 3Zm7 12 .8 2.200L22 18l-2.2.8L19 21l-.8-2.200L16 18l2.2-.8L19 15Z",
  infinity: "M6.5 8a4 4 0 1 0 0 8c2.5 0 4.5-2 5.5-4s3-4 5.5-4a4 4 0 1 1 0 8c-2.5 0-4.5-2-5.5-4s-3-4-5.5-4Z",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-12a2.5 2.5 0 1 1 3.5 2.300c-.7.4-1 .9-1 1.700m0 3h.01",
  mail: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm0 1.5 8 6 8-6",
  zap: "M13 2 4 14h7l-1 8 9-12h-7l1-8Z",
  print: "M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7v-7Z",
  filter: "M3 5h18l-7 8.500V20l-4-2v-4.500L3 5Z",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-3h.01",
  heart: "M12 20s-8-4.8-8-10.500A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.500C20 15.2 12 20 12 20Z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-5 w-5", label }: { name: IconName; className?: string; label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

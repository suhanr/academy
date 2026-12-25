import { useId } from "react";
import { COVER_THEMES } from "@/lib/catalog-meta";
import { Icon, type IconName } from "./Icon";

// Generated cover artwork: every course gets a distinct picture in the site's own blues and greys,
// without any image upload (and without a single external request, which the CSP would block anyway).

const THEMES: Array<{ from: string; to: string; accent: string }> = [
  { from: "#0a4a9e", to: "#0d6adc", accent: "#b6d2f9" },
  { from: "#010916", to: "#0a4a9e", accent: "#8fc6ff" },
  { from: "#414447", to: "#1a2332", accent: "#d1d8e2" },
  { from: "#0d6adc", to: "#07306a", accent: "#b6d2f9" },
  { from: "#172033", to: "#414447", accent: "#8fc6ff" },
  { from: "#07306a", to: "#010916", accent: "#6ea6f6" },
  { from: "#0b4691", to: "#172033", accent: "#d9e8fc" },
  { from: "#010916", to: "#172033", accent: "#6ea6f6" },
];

function Pattern({ kind, accent }: { kind: number; accent: string }) {
  const common = { fill: "none", stroke: accent, strokeOpacity: 0.28, strokeWidth: 1.5 } as const;
  switch (kind % 4) {
    case 0:
      return (
        <g {...common}>
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={330} cy={40} r={30 + i * 34} />
          ))}
        </g>
      );
    case 1:
      return (
        <g {...common}>
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M${-40 + i * 36} 235 L${120 + i * 36} -10`} />
          ))}
        </g>
      );
    case 2:
      return (
        <g fill={accent} fillOpacity={0.3}>
          {Array.from({ length: 6 }, (_, r) =>
            Array.from({ length: 11 }, (_, c) => <circle key={`${r}-${c}`} cx={20 + c * 38} cy={25 + r * 38} r={2.5} />),
          )}
        </g>
      );
    default:
      return (
        <g {...common}>
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M-10 ${150 + i * 22} Q 100 ${100 + i * 22} 200 ${150 + i * 22} T 410 ${140 + i * 22}`} />
          ))}
        </g>
      );
  }
}

/** A 16:9 cover. Decorative: the course title next to it carries the meaning. */
export function CourseCover({
  theme,
  icon,
  image,
  className = "",
  eager = false,
}: {
  theme: number;
  icon: IconName;
  /** A library image (site path). When set it replaces the generated artwork. */
  image?: string | null;
  className?: string;
  /** The cover stands on the first screen. */
  eager?: boolean;
}) {
  const id = useId();
  const index = ((theme % COVER_THEMES) + COVER_THEMES) % COVER_THEMES;
  const colors = THEMES[index];
  // Only our own media route is ever shown (the CSP would block anything else anyway).
  if (image && image.startsWith("/media/")) {
    return (
      <div className={`relative aspect-video w-full overflow-hidden bg-slate-200 ${className}`} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div className={`relative aspect-video w-full overflow-hidden ${className}`} aria-hidden="true">
      <svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={colors.from} />
            <stop offset="1" stopColor={colors.to} />
          </linearGradient>
        </defs>
        <rect width="400" height="225" fill={`url(#${id}-g)`} />
        <Pattern kind={index} accent={colors.accent} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-16 w-16 items-center justify-center bg-white/15 text-white ring-1 ring-white/30 tb:h-20 tb:w-20">
          <Icon name={icon} className="h-8 w-8 tb:h-9 tb:w-9" />
        </span>
      </div>
    </div>
  );
}

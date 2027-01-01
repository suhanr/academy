// A tea stall by a road, drawn so that one word of a request can change it: the light, the
// distance or the way it is drawn.

export type Light = "noon" | "evening" | "rain";
export type SceneLook = { light: Light; near: boolean; line: boolean };

const SKY: Record<Light, [string, string, string]> = {
  // sky, far houses, road
  noon: ["#b9dcfb", "#8fbce8", "#cfd6df"],
  evening: ["#1b2f63", "#14224a", "#2c3a5c"],
  rain: ["#8b9bb0", "#6f8098", "#5d6b7f"],
};

export function Scene({ light, near, line, label, className = "" }: SceneLook & { label: string; className?: string }) {
  const [sky, houses, road] = line ? ["#ffffff", "#ffffff", "#ffffff"] : SKY[light];
  const dark = light === "evening";
  const c = (color: string) => (line ? "#ffffff" : color);
  return (
    <svg viewBox={near ? "150 92 120 67.5" : "0 0 320 180"} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label} className={className} stroke={line ? "#010916" : "none"} strokeWidth={line ? (near ? 0.7 : 1.4) : 0} strokeLinejoin="round">
      <rect width="320" height="180" fill={sky} stroke="none" />
      {dark ? <circle cx="268" cy="32" r="11" fill={c("#f3efd8")} /> : light === "noon" ? <circle cx="268" cy="34" r="15" fill={c("#ffd34d")} /> : null}
      <path d="M0 128V84h34V66h40v28h30V74h44v54zM232 128V80h30V62h34v26h24v40z" fill={houses} />
      {dark ? [[12, 94], [44, 78], [58, 78], [114, 86], [272, 74], [246, 92]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="7" height="9" fill={c("#ffcf70")} />) : null}
      <rect x="-5" y="126" width="330" height="60" fill={road} />
      {/* the stall */}
      <rect x="112" y="76" width="6" height="80" fill={c("#6b4a2f")} />
      <rect x="222" y="76" width="6" height="80" fill={c("#6b4a2f")} />
      <rect x="118" y="78" width="104" height="48" fill={c(dark ? "#f0b357" : "#e9dcc4")} />
      <path d="M100 76 116 54h108l16 22z" fill={c("#0d6adc")} />
      <path d="M100 76h140v7H100z" fill={c("#ffffff")} />
      {[107, 127, 147, 167, 187, 207, 227].map((x) => <rect key={x} x={x} y="76" width="10" height="7" fill={c("#0d6adc")} stroke="none" opacity={line ? 0 : 1} />)}
      {/* the keeper */}
      <path d="M146 126v-18c0-9 6-13 13-13s13 4 13 13v18z" fill={c("#c2412d")} />
      <circle cx="159" cy="87" r="8.5" fill={c("#9a6440")} />
      <path d="M150.500 86c0-7 4-10 8.500-10s8.500 3 8.500 10c-3-3-5-4-8.500-4s-5.500 1-8.500 4z" fill={c("#1a1a1f")} />
      {/* counter, kettle, cups */}
      <rect x="112" y="126" width="116" height="30" fill={c("#8a5d38")} />
      <rect x="108" y="122" width="124" height="6" fill={c("#b07a4b")} />
      <path d="M182 122c-3-12 2-19 10-19s13 7 10 19z" fill={c("#a9b4c2")} />
      <path d="M202 112l9-6 1 2-8 10z" fill={c("#a9b4c2")} />
      <path d="M184 104c0-9 16-9 16 0" fill="none" stroke={line ? "#010916" : "#5b6678"} strokeWidth="1.8" />
      <path d="M215 112h10l-1.500 10h-7z" fill={c("#fffaf0")} />
      <path d="M216 115h8l-1 6h-6z" fill={c("#b3541e")} stroke="none" />
      <path d="M134 113h8l-1 9h-6z" fill={c("#fffaf0")} />
      <path className="motion-safe:animate-pulse" d="M218 109c-2-3 2-4 0-8M222 109c-2-3 2-4 0-8" fill="none" stroke={line ? "#010916" : "#ffffff"} strokeWidth="1" />
      {dark ? <><path d="M170 76v10" stroke="#010916" strokeWidth="1" /><circle cx="170" cy="89" r="4" fill={c("#fff3c4")} /><path d="M170 89 128 126h84z" fill="#ffe08a" opacity={line ? 0 : 0.35} stroke="none" /></> : null}
      {light === "rain" ? Array.from({ length: 44 }, (_, i) => <path key={i} d={`M${(i * 53) % 330} ${(i * 37) % 170}l-4 12`} stroke={line ? "#010916" : "#e5eefb"} strokeWidth="1" opacity=".75" />) : null}
    </svg>
  );
}

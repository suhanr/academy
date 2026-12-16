const MAX_IP_LENGTH = 64;
const IPV4_WITH_PORT = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/;
const BRACKETED_IPV6_WITH_PORT = /^\[([0-9a-fA-F:.]+)\]:\d+$/;

/**
 * Picks the client address out of an `x-forwarded-for` header value.
 *
 * Each proxy appends the address it saw, so the LAST entry is the one added by our own trusted
 * proxy; the first entries are supplied by the client and can be spoofed to dodge rate limits.
 * Returns "unknown" when nothing usable is present. The result is capped at 64 characters.
 */
export function getClientIp(forwardedFor: string | null | undefined): string {
  if (!forwardedFor) return "unknown";
  const entries = forwardedFor
    .split(",")
    .map((e) => e.trim())
    .filter((e) => e.length > 0);
  const last = entries[entries.length - 1];
  if (!last) return "unknown";
  const ip = (IPV4_WITH_PORT.exec(last)?.[1] ?? BRACKETED_IPV6_WITH_PORT.exec(last)?.[1] ?? last).slice(
    0,
    MAX_IP_LENGTH,
  );
  return ip;
}

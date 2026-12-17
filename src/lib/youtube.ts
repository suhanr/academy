const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Pulls the video id out of any common YouTube link (watch, youtu.be, shorts, live, embed) or a
 * bare 11-character id. Returns null for anything else, so a pasted value can never become an
 * arbitrary iframe address.
 */
export function parseYouTubeId(input: string | null | undefined): string | null {
  const value = (input ?? "").trim();
  if (!value) return null;
  if (ID.test(value)) return value;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "").toLowerCase();
  let candidate: string | null = null;
  if (host === "youtu.be") {
    candidate = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") candidate = url.searchParams.get("v");
    else if (["embed", "shorts", "live", "v"].includes(parts[0] ?? "")) candidate = parts[1] ?? null;
  }
  return candidate && ID.test(candidate) ? candidate : null;
}

/** Privacy-friendly embed address that starts muted (browsers only allow muted autoplay) and loops. */
export function youTubeEmbedUrl(id: string): string {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    loop: "1",
    playlist: id,
    playsinline: "1",
    rel: "0",
    modestbranding: "1",
    iv_load_policy: "3",
  });
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}

/** Embed address for a player the visitor started with a click: it plays at once, with sound. */
export function youTubePlayUrl(id: string): string {
  const params = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", modestbranding: "1", iv_load_policy: "3" });
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}

import { describe, expect, it } from "vitest";
import { parseYouTubeId, youTubeEmbedUrl } from "@/lib/youtube";

describe("parseYouTubeId", () => {
  const id = "dQw4w9WgXcQ";
  it("reads the common link shapes", () => {
    for (const url of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&t=10s`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}?si=abc`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/live/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `www.youtube.com/watch?v=${id}`,
      id,
    ]) {
      expect(parseYouTubeId(url)).toBe(id);
    }
  });
  it("refuses everything else", () => {
    for (const url of ["", "   ", "https://evil.example/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=short", "javascript:alert(1)", "https://www.youtube.com/playlist?list=PL1"]) {
      expect(parseYouTubeId(url)).toBeNull();
    }
    expect(parseYouTubeId(null)).toBeNull();
  });
  it("builds a muted, looping, privacy-enhanced embed", () => {
    const url = new URL(youTubeEmbedUrl("dQw4w9WgXcQ"));
    expect(url.origin).toBe("https://www.youtube-nocookie.com");
    expect(url.pathname).toBe("/embed/dQw4w9WgXcQ");
    expect(url.searchParams.get("autoplay")).toBe("1");
    expect(url.searchParams.get("mute")).toBe("1");
    expect(url.searchParams.get("playlist")).toBe("dQw4w9WgXcQ");
  });
});

import type { Refusal } from "@/server/video/grants";

/** Why the player stopped. "expired" never gets here: the session asks for a new grant by itself. */
export type StopReason = Exclude<Refusal, "expired"> | "error";
export type OnStop = (why: StopReason, retryAfterSec?: number) => void;

type Answer = { status: number; body: { error?: Refusal | "busy"; retryAfterSec?: number; token?: string; videoId?: string; durationSec?: number | null; ttlSec?: number; beatSec?: number } };

const FINAL: readonly StopReason[] = ["login", "none", "preparing", "elsewhere", "tooFast"];
const RETRY_MS = 2000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The player's side of a playback grant (see src/server/video/grants.ts): gets one when the student
 * presses play, renews it while the video plays, and replaces it by itself after a sleep or a lost
 * connection. It never takes the place of another player by itself; then it stops and says so.
 */
export class PlaybackSession {
  videoId: string | null = null;
  durationSec: number | null = null;
  private token: string | null = null;
  private expiresAt = 0;
  private beatMs = 20_000;
  private lastBeat = 0;
  private holdUntil = 0;
  /** The stream refused the token, so ask the server what is wrong before using it again. */
  private doubted = false;
  private closed = false;
  private renewing: Promise<void> | null = null;

  constructor(
    private readonly lessonId: string,
    private readonly native: boolean,
    private readonly onStop: OnStop,
    /** A new token replaced the old one while playing. */
    private readonly onNewToken: () => void = () => undefined,
  ) {}

  /** The student pressed play here: other players of the account stop. False when it was refused. */
  async start(): Promise<boolean> {
    await this.issue(true);
    return !this.closed;
  }

  close(): void {
    this.closed = true;
  }

  /** The current token, for one request. Waits while the server asked us to slow down. */
  async use(): Promise<string> {
    while (!this.closed && Date.now() < this.holdUntil) await wait(this.holdUntil - Date.now());
    if (this.doubted || Date.now() >= this.expiresAt) await this.renew();
    if (this.closed || !this.token) throw new Error("playback stopped");
    return this.token;
  }

  /** Called with every refused request of the stream. */
  refused(status: number, retryAfterSec: number | null): void {
    if (status === 429) this.holdUntil = Math.max(this.holdUntil, Date.now() + (retryAfterSec || 2) * 1000);
    if (status === 403) this.doubted = true;
  }

  /** Called often while the video plays; talks to the server only when it is time. */
  beat(): void {
    if (!this.closed && this.token && Date.now() - this.lastBeat >= this.beatMs) void this.renew();
  }

  private renew(): Promise<void> {
    this.renewing ??= this.doRenew().finally(() => {
      this.renewing = null;
    });
    return this.renewing;
  }

  private async doRenew(): Promise<void> {
    this.lastBeat = Date.now();
    const answer = await this.ask("PUT", { token: this.token });
    if (!answer) return;
    if (answer.status === 200) {
      this.expiresAt = Date.now() + (answer.body.ttlSec ?? 0) * 1000;
      this.doubted = false;
    } else if (answer.body.error === "expired") {
      await this.issue(false);
      if (!this.closed) this.onNewToken();
    } else this.stop(answer);
  }

  private async issue(takeOver: boolean): Promise<void> {
    const answer = await this.ask("POST", { lessonId: this.lessonId, native: this.native, takeOver });
    if (!answer) return;
    const { token, videoId, durationSec, ttlSec, beatSec } = answer.body;
    // A replaced video needs a fresh start: this one's segments are gone.
    if (answer.status !== 200 || !token || !videoId || (this.videoId !== null && this.videoId !== videoId)) return this.stop(answer);
    this.token = token;
    this.videoId = videoId;
    this.durationSec = durationSec ?? null;
    this.lastBeat = Date.now();
    this.beatMs = (beatSec ?? 20) * 1000;
    this.expiresAt = this.lastBeat + (ttlSec ?? 0) * 1000;
    this.doubted = false;
  }

  private stop({ body }: Answer): void {
    if (this.closed) return;
    this.closed = true;
    this.onStop(FINAL.find((why) => why === body.error) ?? "error", body.retryAfterSec);
  }

  /** One question to the server, repeated while the network or the server is away. Null once closed. */
  private async ask(method: "POST" | "PUT", body: object): Promise<Answer | null> {
    while (!this.closed) {
      try {
        const res = await fetch("/api/stream/grant", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const data = ((await res.json().catch(() => ({}))) ?? {}) as Answer["body"];
        const later = res.status >= 500 || (res.status === 429 && data.error !== "tooFast");
        if (!later) return this.closed ? null : { status: res.status, body: data };
      } catch {
        // Offline: try again below.
      }
      await wait(RETRY_MS);
    }
    return null;
  }
}

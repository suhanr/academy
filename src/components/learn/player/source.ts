import type Hls from "hls.js";
import type { LoadPolicy, Loader, LoaderCallbacks, LoaderConfiguration, LoaderContext } from "hls.js";
import { maskKey } from "@/lib/video-key";
import type { PlaybackSession } from "./session";

/** Seconds of video kept ready. Small right after a jump, so looking around stays cheap. */
const BUFFER_SEC = 30;
const BUFFER_AFTER_JUMP_SEC = 12;

type HlsClass = typeof Hls;
let library: Promise<HlsClass> | undefined;
/** Loads hls.js once; called early so that pressing play does not have to wait for it. */
export function loadLibrary(): Promise<HlsClass> {
  library ??= import("hls.js").then((m) => m.default);
  library.catch(() => (library = undefined));
  return library;
}

/** True where only the browser itself can play the stream (iPhones before iOS 17.1). */
export async function needsNative(): Promise<boolean> {
  return !(await loadLibrary()).isSupported();
}

/** A lost connection or a slow server is never final: keep asking, a little slower each time. */
const patient: LoadPolicy = {
  default: {
    maxTimeToFirstByteMs: 15_000,
    maxLoadTimeMs: 120_000,
    timeoutRetry: { maxNumRetry: 10_000, retryDelayMs: 500, maxRetryDelayMs: 3000 },
    errorRetry: {
      maxNumRetry: 10_000,
      retryDelayMs: 500,
      maxRetryDelayMs: 3000,
      // 403 and 429 are about the grant and the pace; the session sorts those out (see PlaybackSession.use).
      shouldRetry: (_config, _count, _timeout, response) => {
        const status = response?.code ?? 0;
        return status < 400 || status >= 500 || status === 403 || status === 429;
      },
    },
  },
};

const tokenOf = (url: string) => new URL(url, location.href).searchParams.get("g") ?? "";

/** The stream's key arrives masked with the token it was asked with; this takes the mask off. */
function unmaskingLoader(Base: HlsClass): new (config: Hls["config"]) => Loader<LoaderContext> {
  return class extends Base.DefaultConfig.loader {
    load(context: LoaderContext, config: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>) {
      if (!("keyInfo" in context)) return super.load(context, config, callbacks);
      super.load(context, config, {
        ...callbacks,
        onSuccess: (response, stats, ctx, details) => {
          maskKey(new Uint8Array(response.data as ArrayBuffer), tokenOf(response.url)).then(
            (key) => callbacks.onSuccess({ ...response, data: key.buffer }, stats, ctx, details),
            () => callbacks.onError({ code: 0, text: "key" }, ctx, details, stats),
          );
        },
      });
    }
  };
}

async function playlist(session: PlaybackSession): Promise<string> {
  const token = await session.use();
  return `/api/stream/${session.videoId}/index.m3u8?g=${token}`;
}

/** Connects the video element to the stream. Returns the function that takes it apart again. */
export async function openSource(video: HTMLVideoElement, session: PlaybackSession, startAt: number, onFatal: () => void): Promise<() => void> {
  const Library = await loadLibrary();
  if (!Library.isSupported()) return openNative(video, session, startAt, onFatal);

  const hls = new Library({
    startPosition: startAt,
    maxBufferLength: BUFFER_SEC,
    maxMaxBufferLength: BUFFER_SEC,
    // hls.js would otherwise fetch many minutes ahead of a small video.
    maxBufferSize: 0,
    backBufferLength: 90,
    loader: unmaskingLoader(Library),
    manifestLoadPolicy: patient,
    playlistLoadPolicy: patient,
    keyLoadPolicy: patient,
    fragLoadPolicy: patient,
    // The playlist is read once, so its addresses carry the first token: put the current one in.
    xhrSetup: async (xhr, url) => {
      const address = new URL(url, location.href);
      address.searchParams.set("g", await session.use());
      xhr.open("GET", address.href, true);
      xhr.addEventListener("load", () => {
        if (xhr.status >= 400) session.refused(xhr.status, Number(xhr.getResponseHeader("Retry-After")) || null);
      });
    },
  });
  const jumped = () => (hls.config.maxBufferLength = BUFFER_AFTER_JUMP_SEC);
  const settled = () => {
    if (hls.config.maxBufferLength !== BUFFER_SEC && !video.seeking) hls.config.maxBufferLength = BUFFER_SEC;
  };
  const settle = setInterval(settled, 5000);
  video.addEventListener("seeking", jumped);

  let rescuedAt = 0;
  hls.on(Library.Events.ERROR, (_event, data) => {
    if (!data.fatal) return;
    // A broken decoder (a tab that slept, a graphics driver that restarted) comes back with a fresh buffer.
    if (data.type === Library.ErrorTypes.MEDIA_ERROR && Date.now() - rescuedAt > 10_000) {
      rescuedAt = Date.now();
      hls.recoverMediaError();
    } else onFatal();
  });
  hls.loadSource(await playlist(session));
  hls.attachMedia(video);
  return () => {
    clearInterval(settle);
    video.removeEventListener("seeking", jumped);
    hls.destroy();
  };
}

async function openNative(video: HTMLVideoElement, session: PlaybackSession, startAt: number, onFatal: () => void): Promise<() => void> {
  const src = await playlist(session);
  const ready = () => {
    if (startAt > 0) video.currentTime = startAt;
  };
  // This player does not say what went wrong. When it was the grant, the session gets a new one and
  // the stream is opened again from outside; otherwise it really failed.
  const failed = () => {
    session.refused(403, null);
    void playlist(session).then((now) => (now === src ? onFatal() : undefined), () => undefined);
  };
  video.addEventListener("loadedmetadata", ready, { once: true });
  video.addEventListener("error", failed);
  video.src = src;
  return () => {
    video.removeEventListener("loadedmetadata", ready);
    video.removeEventListener("error", failed);
    video.removeAttribute("src");
    video.load();
  };
}

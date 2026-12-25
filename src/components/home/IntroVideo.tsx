import { HeroMotion } from "@/components/art/HeroMotion";
import { VideoCard } from "@/components/home/VideoCard";
import type { MessageKey } from "@/lib/i18n";
import { getHeroVideo } from "@/server/media/service";
import { getSetting } from "@/server/settings/service";

/** The introduction video and the picture on it, both picked by the owner in /admin/settings. */
export async function getIntro() {
  const [path, image] = await Promise.all([getSetting("hero.video"), getSetting("hero.image")]);
  return { video: await getHeroVideo(path), photo: image.startsWith("/media/") ? image : null };
}

export function IntroVideo({
  intro,
  fallbackHref,
  t,
  lazy = false,
  ...card
}: {
  intro: Awaited<ReturnType<typeof getIntro>>;
  /** Where the play button leads while no video is set. */
  fallbackHref: string;
  t: (key: MessageKey) => string;
  /** The picture is not on the first screen. */
  lazy?: boolean;
  wrapClassName?: string;
  wrapPlayingClassName?: string;
  backdrop?: boolean;
  className?: string;
}) {
  return (
    <VideoCard
      {...card}
      video={intro.video}
      fallbackHref={fallbackHref}
      title={t("home.hero.videoTitle")}
      labels={{
        play: t("home.hero.play"),
        pause: t("video.pause"),
        mute: t("video.mute"),
        unmute: t("video.unmute"),
        fullscreen: t("video.fullscreen"),
        close: t("video.close"),
        seek: t("video.seek"),
        speed: t("video.speed"),
        back: t("video.back"),
        forward: t("video.forward"),
        expand: t("video.expand"),
        shrink: t("video.shrink"),
        more: t("video.more"),
        volume: t("video.volume"),
      }}
      poster={
        <div className="absolute inset-0">
          {intro.photo ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={intro.photo} alt="" loading={lazy ? "lazy" : undefined} decoding="async" className="h-full w-full object-cover" />
              <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(transparent_55%,rgb(1_9_22/0.65))]" />
            </>
          ) : (
            <div className="absolute inset-0">
              <HeroMotion mini />
            </div>
          )}
          <p className="label absolute bottom-3 left-4 right-4 flex justify-between text-white/85">
            <span className="whitespace-nowrap">{t("home.hero.watch")}</span>
          </p>
        </div>
      }
    />
  );
}

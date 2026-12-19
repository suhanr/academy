import type { MessageKey } from "@/lib/i18n/en";

/** Every string the media library and picker components need, translated on the server (they are client components). */
export const MEDIA_LABEL_KEYS = [
  "admin.media.title",
  "admin.media.intro",
  "admin.media.upload",
  "admin.media.dropHint",
  "admin.media.uploading",
  "admin.media.search",
  "admin.media.empty",
  "admin.media.noMatch",
  "admin.media.fieldTitle",
  "admin.media.fieldAlt",
  "admin.media.save",
  "admin.media.saving",
  "admin.media.saved",
  "admin.media.replace",
  "admin.media.replacing",
  "admin.media.delete",
  "admin.media.deleteConfirm",
  "admin.media.usedBy",
  "admin.media.size",
  "admin.media.dimensions",
  "admin.media.copyLink",
  "admin.media.copied",
  "admin.media.errFailed",
  "admin.media.processing",
  "admin.media.duration",
  "admin.media.videoTag",
  "admin.media.emptyVideo",
  "admin.media.noneVideo",
  "admin.media.chooseVideo",
  "admin.media.changeVideo",
  "admin.media.pickVideoTitle",
  "admin.media.errUnsupported",
  "admin.media.close",
  "admin.media.choose",
  "admin.media.change",
  "admin.media.remove",
  "admin.media.none",
  "admin.media.pickTitle",
  "admin.media.use",
  "admin.media.selected",
  "admin.media.details",
  "error.generic",
] as const satisfies readonly MessageKey[];

export type MediaLabels = Record<(typeof MEDIA_LABEL_KEYS)[number], string>;

export function mediaLabels(t: (key: MessageKey) => string): MediaLabels {
  return Object.fromEntries(MEDIA_LABEL_KEYS.map((k) => [k, t(k)])) as MediaLabels;
}

const MOVE_MS = 7000;
const LOOK_MS = 1000;
const COLOR = "rgba(255, 255, 255, 0.5)";
const LAYER = 2;

// Written with !important on the element itself, so no style sheet can win against it.
const STYLE: Record<string, string> = {
  position: "absolute",
  display: "block",
  visibility: "visible",
  opacity: "1",
  "z-index": String(LAYER),
  color: COLOR,
  "-webkit-text-fill-color": COLOR,
  "text-shadow": "0 0 3px rgba(1, 9, 22, 0.75)",
  "font-size": "clamp(12px, 1.7cqw, 26px)",
  "line-height": "1.4",
  "white-space": "nowrap",
  "pointer-events": "none",
  "user-select": "none",
  "forced-color-adjust": "none",
  transform: "none",
  filter: "none",
  "clip-path": "none",
  "mask-image": "none",
};

/**
 * The viewer's name and email over the picture, so a leaked recording says whose it is. It changes
 * its place every few seconds. When it is removed, hidden, restyled or left behind (only the video
 * put on full screen), `onTamper` is called and a fresh one is put in its place.
 *
 * It is not a React element on purpose: React could not bring back what somebody deleted.
 */
export function guardWatermark(wrapper: HTMLElement, video: HTMLVideoElement, text: string, onTamper: () => void): { check: () => boolean; destroy: () => void } {
  let mark = document.createElement("span");

  const place = () => {
    // Clear of the controls at the bottom, and never past the right edge.
    const room = Math.max(0, 1 - mark.offsetWidth / Math.max(1, wrapper.clientWidth) - 0.06);
    mark.style.setProperty("top", `${(5 + Math.random() * 62).toFixed(1)}%`, "important");
    mark.style.setProperty("left", `${((0.03 + Math.random() * room) * 100).toFixed(1)}%`, "important");
  };
  const build = () => {
    mark.remove();
    mark = document.createElement("span");
    mark.textContent = text;
    mark.className = "notranslate";
    mark.translate = false;
    mark.ariaHidden = "true";
    for (const [name, value] of Object.entries(STYLE)) mark.style.setProperty(name, value, "important");
    wrapper.append(mark);
    place();
    changes.observe(mark, { attributes: true, childList: true, characterData: true, subtree: true });
    // Our own changes are no reason to look again: that would never end while something hides the name.
    changes.takeRecords();
  };

  const intact = (): boolean => {
    if (!wrapper.offsetWidth) return true; // the whole player is out of sight
    if (mark.parentElement !== wrapper || !wrapper.contains(video) || mark.textContent !== text) return false;
    if (document.fullscreenElement && !document.fullscreenElement.contains(mark)) return false;
    const s = getComputedStyle(mark);
    const box = mark.getBoundingClientRect();
    const frame = wrapper.getBoundingClientRect();
    return (
      s.display === "block" &&
      s.visibility === "visible" &&
      s.position === "absolute" &&
      s.color === COLOR &&
      s.webkitTextFillColor === COLOR &&
      Number(s.opacity) === 1 &&
      Number(s.zIndex) === LAYER &&
      !(Number(getComputedStyle(video).zIndex) >= LAYER) &&
      [s.transform, s.filter, s.clipPath, s.maskImage || "none"].every((v) => v === "none") &&
      box.width > 40 &&
      box.height > 8 &&
      box.right > frame.left &&
      box.left < frame.right &&
      box.bottom > frame.top &&
      box.top < frame.bottom
    );
  };
  const check = (): boolean => {
    if (intact()) return true;
    onTamper();
    build();
    return intact();
  };

  const changes = new MutationObserver(check);
  changes.observe(wrapper, { childList: true });
  changes.observe(video, { attributes: true, attributeFilter: ["style", "class"] });
  build();
  const mover = setInterval(place, MOVE_MS);
  const looker = setInterval(check, LOOK_MS);
  return {
    check,
    destroy: () => {
      clearInterval(mover);
      clearInterval(looker);
      changes.disconnect();
      mark.remove();
    },
  };
}

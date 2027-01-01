import student from "./student.jpg";
import office from "./office.jpg";
import editor from "./editor.jpg";
import journalist from "./journalist.jpg";
import freelancer from "./freelancer.jpg";
import researcher from "./researcher.jpg";
import entrepreneur from "./entrepreneur.jpg";
import honey_raw from "./honey-raw.jpg";
import honey_white from "./honey-white.jpg";
import honey_wood from "./honey-wood.jpg";
import honey_eid from "./honey-eid.jpg";
import receipts from "./receipts.jpg";

/** A short silent loop and the picture that stands in for it. */
export type ClipFile = { video: string; poster: string };

// `new URL` is what makes the bundler copy the file; it has to be written out for each one.
const clip = (video: URL, poster: { src: string }): ClipFile => ({ video: video.pathname, poster: poster.src });

/** The seven professions, 4:3. Rendered for this site from 3D scenes. */
export const CLIPS = {
  student: clip(new URL("./student.mp4", import.meta.url), student),
  office: clip(new URL("./office.mp4", import.meta.url), office),
  editor: clip(new URL("./editor.mp4", import.meta.url), editor),
  journalist: clip(new URL("./journalist.mp4", import.meta.url), journalist),
  freelancer: clip(new URL("./freelancer.mp4", import.meta.url), freelancer),
  researcher: clip(new URL("./researcher.mp4", import.meta.url), researcher),
  entrepreneur: clip(new URL("./entrepreneur.mp4", import.meta.url), entrepreneur),
};

/** Pictures the practice pieces work with, 4:3. */
export const PICTURES = {
  honeyRaw: honey_raw.src,
  honeyWhite: honey_white.src,
  honeyWood: honey_wood.src,
  honeyEid: honey_eid.src,
  receipts: receipts.src,
};

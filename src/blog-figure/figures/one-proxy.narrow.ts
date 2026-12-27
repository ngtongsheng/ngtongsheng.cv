// The camera of the overview figure for a narrow box, such as a phone. It shows one part after the other, close
// enough to read. No DOM here, so Node can read it too.
import type { CameraFrame } from "../camera.ts";
import { spokenIn } from "../script.ts";
import { timing } from "./one-proxy.timing.ts";

const spoken = spokenIn(timing);
/** The camera sets off a little early, so that it is there when the word is said. */
const before = (time: number) => time - 0.6;
/** An upright area by its middle, about as tall for its width as the card of a phone. */
const at = (x: number, y: number, width: number) => {
  const height = width * 1.38;
  return { x: x - width / 2, y: y - height / 2, width, height };
};

export const narrowFrames: CameraFrame[] = [
  { at: 0, area: at(93, 215, 220) },
  // The user, the question and the agent host together, on the laptop.
  { at: before(spoken("person")), area: at(197, 230, 362) },
  { at: before(spoken("skills")), area: at(297, 265, 250) },
  { at: before(spoken("calls")), area: at(465, 210, 250) },
  { at: before(spoken("token")), area: at(545, 185, 232) },
  { at: spoken("one credential proxy") + 0.1, area: at(685, 190, 270), seconds: 0.8 },
  { at: before(spoken("checks")), area: at(716, 190, 325) },
  { at: before(spoken("method")), area: at(716, 260, 325) },
  { at: before(spoken("adds")), area: at(716, 330, 325) },
  { at: before(spoken("company system")), area: at(1033, 250, 325) },
  { at: before(spoken("each reply")), area: at(1010, 500, 340) },
  { at: spoken("travels") - 0.1, area: at(690, 540, 420), seconds: 0.7 },
  { at: spoken("back to") + 0.1, area: at(480, 290, 300), seconds: 0.8 },
  { at: before(spoken("every call")), area: at(770, 270, 300) },
  { at: before(spoken("sends", 2)), area: at(1030, 270, 330) },
  { at: before(spoken("or to")), area: at(1025, 375, 325) },
  { at: before(spoken("the gateway")), area: at(1060, 420, 260) },
  { at: before(spoken("the proxy cannot")), area: at(716, 410, 330) },
  { at: before(spoken("on the way")), area: at(1045, 500, 300) },
  { at: before(spoken("goes", 2) + 0.3), area: at(790, 560, 290) },
  { at: spoken("placeholders") + 0.6, area: at(555, 575, 250), seconds: 0.8 },
  { at: spoken("scrubbed reply") + 0.55, area: at(480, 340, 250), seconds: 2 },
  { at: before(spoken("so every call")), area: at(770, 230, 300) },
  // The proxy and the scrubber, not the whole figure, which is too small to read here. The still figure, which can
  // be swiped, comes back at the end.
  { at: before(spoken("and every")), area: at(755, 470, 330), seconds: 1.2 },
];

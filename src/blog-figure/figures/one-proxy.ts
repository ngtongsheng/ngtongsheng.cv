import { viewAt } from "../camera.ts";
import { isStepping } from "../easing.ts";
import { layPaper } from "../paper.ts";
import { revealArrow, revealBox } from "../reveal.ts";
import type { Draw } from "../stage.ts";
import { takeApart } from "../take-apart.ts";
import { runTraffic } from "../traffic.ts";
import { arrowMoments, boxMoments, reply, traffic, wideFrames } from "./one-proxy.beats.ts";
import { drawCall } from "./one-proxy.call.ts";
import { narrowFrames } from "./one-proxy.narrow.ts";
import { drawDenials, drawLeases, drawOnwardCalls } from "./one-proxy.proxy-exits.ts";
import { drawReplies } from "./one-proxy.replies.ts";

/** Under this width of the box, in pixels, the wide frames would make the text too small. */
const NARROW = 700;

export const draw: Draw = (svg) => {
  const figure = takeApart(svg);
  const { paper, between, front } = figure.world;
  layPaper(paper, "ov-play-paper");
  const boxes = Object.entries(boxMoments).map(([name, moments]) => ({ name, box: figure.box(name), moments }));
  const arrows = arrowMoments.map((moments, index) => ({ arrow: figure.arrow(index), moments }));
  const movers = [
    drawReplies(between, "ov-play-below"),
    drawOnwardCalls(front),
    drawLeases(front),
    drawDenials(front),
    ...traffic.map((lane) => runTraffic(front, lane)),
    drawCall(front),
  ];

  return {
    seek(time, screen) {
      const { x, y, width, height } = viewAt(screen.width < NARROW ? narrowFrames : wideFrames, time, screen);
      svg.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
      for (const { name, box, moments } of boxes) {
        revealBox(box, time, moments, name === "PII scrubber" ? scrubberTurn(time) : 0);
      }
      for (const { arrow, moments } of arrows) revealArrow(arrow, time, moments);
      for (const move of movers) move(time);
    },
  };
};

/** The scrubber rattles while it works. */
function scrubberTurn(time: number): number {
  const [from, to] = reply.scrubbed;
  if (isStepping() || time <= from || time >= to) return 0;
  return 0.6 * Math.sin((time - from) * 46) * Math.sin((Math.PI * (time - from)) / (to - from));
}

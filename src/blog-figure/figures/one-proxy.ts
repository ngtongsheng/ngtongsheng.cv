import { viewAt } from "../camera.ts";
import { layPaper } from "../paper.ts";
import { revealArrow, revealBox } from "../reveal.ts";
import type { Draw } from "../stage.ts";
import { takeApart } from "../take-apart.ts";
import { arrowStarts, boxStarts, wideFrames } from "./one-proxy.beats.ts";

export const draw: Draw = (svg) => {
  const figure = takeApart(svg);
  layPaper(figure.world.paper, "ov-play-paper");
  const boxes = Object.entries(boxStarts).map(([name, at]) => ({ box: figure.box(name), at }));
  const arrows = arrowStarts.map(({ at }, index) => ({ arrow: figure.arrow(index), at }));

  return {
    seek(time, screen) {
      const { x, y, width, height } = viewAt(wideFrames, time, screen);
      svg.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
      for (const { box, at } of boxes) revealBox(box, time, at);
      for (const { arrow, at } of arrows) revealArrow(arrow, time, at);
    },
  };
};

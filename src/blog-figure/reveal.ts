import { easeInOut, easeOut, lerp, overshoot, progress } from "./easing.ts";
import type { FigureArrow, FigureBox } from "./take-apart.ts";

/** Draws the outline of a box from `start` on, then its ground and its texts. */
export function revealBox(box: FigureBox, time: number, start: number): void {
  box.group.style.display = time <= start ? "none" : "";
  if (time <= start) return;
  const { x, y } = box.centre;
  const scale = lerp(0.9, 1, progress(time, start, 0.55, overshoot));
  box.group.setAttribute("transform", `translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`);
  drawLine(box.outline, box.dashed, progress(time, start, 0.55, easeOut));
  box.fill.style.opacity = String(progress(time, start + 0.18, 0.45, easeOut));
  box.contents.forEach((content, index) => {
    const share = progress(time, start + 0.25 + index * 0.16, 0.35, easeOut);
    content.style.opacity = String(share);
    content.setAttribute("transform", `translate(0 ${(1 - share) * 5})`);
  });
}

/** Draws an arrow from its tail to its head; the head and the labels come last. */
export function revealArrow(arrow: FigureArrow, time: number, start: number, seconds = 0.9): void {
  const share = progress(time, start, seconds, easeInOut);
  arrow.line.style.display = share === 0 ? "none" : "";
  drawLine(arrow.line, arrow.dashed, share);
  arrow.line.setAttribute("marker-end", share > 0.985 ? arrow.marker : "");
  for (const label of arrow.labels) label.style.opacity = String(progress(time, start + seconds * 0.7, 0.4));
}

/** `pathLength` is 1 on every line. A dashed line already uses its dashes, so it fades in. */
function drawLine(line: SVGElement, dashed: boolean, share: number): void {
  if (dashed) {
    line.removeAttribute("pathLength");
    line.style.opacity = String(share);
    return;
  }
  line.style.strokeDasharray = share < 1 ? "1 1" : "";
  line.style.strokeDashoffset = share < 1 ? String(1 - share) : "";
}

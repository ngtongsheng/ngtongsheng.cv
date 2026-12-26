import { easeInOut, easeOut, lerp, overshoot, progress } from "./easing.ts";
import type { FigureArrow, FigureBox } from "./take-apart.ts";

export type BoxMoments = {
  start: number;
  /** When each text or badge comes, in the order of the figure. Without it they follow the outline. */
  contents?: readonly number[];
  /** From when to when the box stands out, because it is the one at work. */
  lifts?: readonly (readonly [from: number, to: number])[];
};

/** Draws the outline of a box from its start on, then its ground and its texts. `turn` tilts it, in degrees. */
export function revealBox(box: FigureBox, time: number, { start, contents, lifts = [] }: BoxMoments, turn = 0): void {
  box.group.style.display = time <= start ? "none" : "";
  if (time <= start) return;
  const { x, y } = box.centre;
  const lift = Math.max(0, ...lifts.map(([from, to]) => liftAt(time, from, to)));
  if (box.layer) {
    // Boxes stand on a layer, so its border stands out and not its size.
    box.outline.style.strokeWidth = lift > 0 ? `calc(var(--dg-stroke) * ${1 + 1.8 * lift})` : "";
  } else {
    const scale = lerp(0.9, 1, progress(time, start, 0.55, overshoot)) * (1 + 0.04 * lift);
    const move = `translate(${x} ${y}) rotate(${turn}) scale(${scale}) translate(${-x} ${-y})`;
    box.group.setAttribute("transform", move);
  }
  drawLine(box.outline, box.dashed, progress(time, start, box.layer ? 0.9 : 0.55, easeOut));
  box.fill.style.opacity = String(progress(time, start + 0.18, 0.45, easeOut));
  box.contents.forEach((content, index) => {
    const share = progress(time, contents?.[index] ?? start + 0.25 + index * 0.16, 0.35, easeOut);
    content.style.opacity = String(share);
    content.setAttribute("transform", `translate(0 ${(1 - share) * 5})`);
  });
}

function liftAt(time: number, from: number, to: number): number {
  return progress(time, from, 0.35, easeOut) - progress(time, to, 0.5, easeInOut);
}

export type ArrowMoments = { start: number; seconds?: number; label?: number };

/** Draws an arrow from its tail to its head; the head and the labels come last. */
export function revealArrow(arrow: FigureArrow, time: number, moments: ArrowMoments): void {
  const { start, seconds = 0.9, label = start + seconds * 0.7 } = moments;
  const share = progress(time, start, seconds, easeInOut);
  arrow.line.style.display = share === 0 ? "none" : "";
  drawLine(arrow.line, arrow.dashed, share);
  arrow.line.setAttribute("marker-end", share > 0.985 ? arrow.marker : "");
  for (const text of arrow.labels) text.style.opacity = String(progress(time, label, 0.4));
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

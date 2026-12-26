import { svgElement } from "./svg.ts";

/** One pixel in units of the drawing, at the width of the post's column: 1200 units on 1022 px. */
const PIXEL = 1200 / 1022;
/** One square of the grid paper, as large as on the still figure. */
const SQUARE = 32 * PIXEL;
/** Far enough past the drawing that no camera frame sees the edge. */
const REACH = 3000;

/** Lays grid paper that moves with the camera. `id` must be the figure's own. */
export function layPaper(parent: SVGGElement, id: string): void {
  const defs = svgElement("defs", {}, parent);
  const size = { width: SQUARE, height: SQUARE };
  const pattern = svgElement("pattern", { id, ...size, patternUnits: "userSpaceOnUse" }, defs);
  const lines = svgElement("path", { d: `M0 0H${SQUARE}V${PIXEL}H${PIXEL}V${SQUARE}H0Z` }, pattern);
  lines.style.fill = "var(--paper-line)";
  const sheet = svgElement("rect", { x: -REACH, y: -REACH, width: 3 * REACH, height: 3 * REACH }, parent);
  sheet.style.fill = `url(#${id})`;
}

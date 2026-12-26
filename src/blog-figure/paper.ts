import { svgElement } from "./svg.ts";

/** One square of the grid paper, in units of the drawing: 32 px at the width of the post's column. */
const SQUARE = 37.5;
/** Far enough past the drawing that no camera frame sees the edge. */
const REACH = 3000;

/** Lays grid paper that moves with the camera. `id` must be the figure's own. */
export function layPaper(parent: SVGGElement, id: string): void {
  const defs = svgElement("defs", {}, parent);
  const size = { width: SQUARE, height: SQUARE };
  const pattern = svgElement("pattern", { id, ...size, patternUnits: "userSpaceOnUse" }, defs);
  const lines = svgElement("path", { d: `M${SQUARE} .5H.5V${SQUARE}` }, pattern);
  lines.style.fill = "none";
  lines.style.stroke = "var(--paper-line)";
  const sheet = svgElement("rect", { x: -REACH, y: -REACH, width: 3 * REACH, height: 3 * REACH }, parent);
  sheet.style.fill = `url(#${id})`;
}

import { svgElement } from "./svg.ts";

const FOLD = 14;
const ROUND = 5;

/** A slip of paper with a folded corner, drawn around its middle. What it carries is added to the group. */
export function paperSlip(parent: SVGElement, width: number, height: number): SVGGElement {
  const group = svgElement("g", {}, parent);
  const [right, bottom] = [width / 2, height / 2];
  const [left, top] = [-right, -bottom];
  const edge = [
    `M${left + ROUND} ${top}H${right - FOLD}L${right} ${top + FOLD}V${bottom - ROUND}`,
    `Q${right} ${bottom} ${right - ROUND} ${bottom}H${left + ROUND}Q${left} ${bottom} ${left} ${bottom - ROUND}`,
    `V${top + ROUND}Q${left} ${top} ${left + ROUND} ${top}Z`,
  ].join("");
  // Flat copies instead of a blur filter, which would be drawn again in every frame.
  for (const drop of [2, 4]) {
    const shadow = svgElement("path", { d: edge, transform: `translate(0 ${drop})` }, group);
    shadow.style.fill = "var(--ink)";
    shadow.style.opacity = "0.09";
  }
  const sheet = svgElement("path", { d: edge }, group);
  sheet.style.fill = "var(--surface)";
  const fold = svgElement("path", { d: `M${right - FOLD} ${top}V${top + FOLD}H${right}Z` }, group);
  fold.style.fill = "var(--surface-2)";
  for (const line of [sheet, fold]) {
    line.style.stroke = "var(--ink)";
    line.style.strokeWidth = "1.4";
    line.style.strokeLinejoin = "round";
  }
  return group;
}

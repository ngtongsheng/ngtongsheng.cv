import { svgElement } from "./svg.ts";

/** A passed check, as a round seal. */
export function tickSeal(parent: SVGElement): SVGGElement {
  const group = svgElement("g", {}, parent);
  const seal = svgElement("circle", { r: 12.5 }, group);
  seal.style.fill = "var(--ok-soft)";
  seal.style.stroke = "var(--ok)";
  seal.style.strokeWidth = "2.2";
  const tick = svgElement("path", { d: "M-5.5 .5L-1.5 4.8L6 -4.2" }, group);
  tick.style.fill = "none";
  tick.style.stroke = "var(--ok)";
  tick.style.strokeWidth = "2.8";
  tick.style.strokeLinecap = "round";
  tick.style.strokeLinejoin = "round";
  return group;
}

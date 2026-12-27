import { svgElement } from "./svg.ts";

/** A key on a round fob. */
export function keyFob(parent: SVGElement): SVGGElement {
  const group = svgElement("g", {}, parent);
  svgElement("circle", { r: 13.5 }, group).style.fill = "var(--accent)";
  const d = "M-1.2 1.2L6.5 -6.5M3.4 -3.4L6 -.8M-4 1.2a2.9 2.9 0 1 0 .1 0";
  const key = svgElement("path", { d }, group);
  key.style.fill = "none";
  key.style.stroke = "var(--accent-ink)";
  key.style.strokeWidth = "2";
  key.style.strokeLinecap = "round";
  return group;
}

/** A key with a ring around it that shows how much of its lease is left. */
export function leasedKey(parent: SVGElement): { group: SVGGElement; showLease(left: number): void } {
  const group = keyFob(parent);
  const ring = () => {
    const circle = svgElement("circle", { r: 17.5, pathLength: 1, transform: "rotate(-90)" }, group);
    circle.style.fill = "none";
    circle.style.strokeWidth = "3.4";
    return circle;
  };
  ring().style.stroke = "var(--line)";
  const rest = ring();
  rest.style.strokeDasharray = "1 1";
  return {
    group,
    showLease(left) {
      rest.style.stroke = left > 0.35 ? "var(--ok)" : "var(--bad)";
      rest.style.strokeDashoffset = String(1 - left);
    },
  };
}

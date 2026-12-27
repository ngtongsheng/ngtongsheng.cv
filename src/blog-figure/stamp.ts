import { lerp, progress } from "./easing.ts";
import { letter } from "./lettering.ts";
import { place } from "./place.ts";
import { svgElement } from "./svg.ts";

/** A red rubber stamp. */
export function rubberStamp(parent: SVGElement, words: string): SVGGElement {
  const group = svgElement("g", {}, parent);
  const width = words.length * 11 + 14;
  const frame = svgElement("rect", { x: -width / 2, y: -12, width, height: 24, rx: 4 }, group);
  frame.style.fill = "var(--bad-soft)";
  frame.style.stroke = "var(--bad)";
  frame.style.strokeWidth = "2.4";
  letter(group, words, { y: 5.5, size: 15, weight: 700, middle: true, colour: "--bad" });
  return group;
}

/** Brings a part down onto the paper, so that it lands at `landing`. */
export function slam(group: SVGGElement, spot: { x: number; y: number; turn: number }, time: number, landing: number) {
  const share = progress(time, landing - 0.2, 0.2);
  place(group, { ...spot, scale: lerp(2.6, 1, share ** 2), opacity: Math.min(share * 2, 1) });
}

import { isStepping, progress } from "./easing.ts";
import { hide, place } from "./place.ts";
import { pointOn, type Route } from "./route.ts";
import { svgElement } from "./svg.ts";

export type Traffic = {
  route: Route;
  from: number;
  to: number;
  /** How long one slip takes for the route. */
  seconds: number;
  slips: number;
  /** A colour token of the blog, as on the arrow below. */
  colour: string;
};

const FADE = 0.4;

/** Small slips that keep running along a route. All are gone `FADE` seconds after `to`. */
export function runTraffic(parent: SVGElement, { route, from, to, seconds, slips, colour }: Traffic) {
  const groups = Array.from({ length: slips }, () => {
    const group = svgElement("g", {}, parent);
    const paper = svgElement("rect", { x: -8, y: -4.5, width: 16, height: 9, rx: 2 }, group);
    paper.style.fill = "var(--surface)";
    paper.style.stroke = `var(${colour})`;
    paper.style.strokeWidth = "1.6";
    return group;
  });
  return (time: number) => {
    // Nothing runs for a reader who asks for less motion.
    const shown = isStepping() ? 0 : progress(time, from, FADE) * (1 - progress(time, to, FADE));
    groups.forEach((group, index) => {
      if (shown === 0) {
        hide(group);
        return;
      }
      const share = ((time - from) / seconds + index / slips) % 1;
      place(group, { ...pointOn(route, share), opacity: Math.min(1, share * 6, (1 - share) * 6) * shown });
    });
  };
}

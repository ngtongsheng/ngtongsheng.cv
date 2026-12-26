import type { Size } from "./camera.ts";
import { inSteps } from "./easing.ts";

/** Shows the figure as it is at `time`, fitted to a box on the screen. Any time, in any order. */
export type Drawing = { seek(time: number, box: Size): void };
/** Takes over a copy of the figure's SVG. */
export type Draw = (svg: SVGSVGElement) => Drawing;

export type Stage = { seek(time: number): void; close(): void };

/** Puts a drawn copy in the place of the figure's SVG. The frame keeps its size, and `close` brings the SVG back. */
export function openStage(frame: HTMLElement, draw: Draw): Stage {
  const original = frame.querySelector("svg");
  if (!original) throw new Error("The figure has no SVG");
  const copy = document.importNode(original, true);
  const drawing = draw(copy);
  const scrolled = frame.scrollLeft;
  // Read once per playing, so a changed setting counts from the next Play.
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let box: Size = { width: 1, height: 1 };
  let width = 0;
  let shown = 0;

  function showOriginal(svg: SVGSVGElement) {
    copy.replaceWith(svg);
    frame.classList.remove("is-playing");
    frame.style.height = "";
  }
  function showCopy(svg: SVGSVGElement) {
    const { height } = frame.getBoundingClientRect();
    svg.replaceWith(copy);
    frame.classList.add("is-playing");
    frame.style.height = `${height}px`;
    frame.scrollLeft = 0;
    // Not the rounded client size: the last picture has to lie exactly on the still figure.
    box = copy.getBoundingClientRect();
    width = frame.clientWidth;
  }
  function paint() {
    if (calm) inSteps(() => drawing.seek(shown, box));
    else drawing.seek(shown, box);
  }

  showCopy(original);
  const resized = new ResizeObserver(() => {
    if (frame.clientWidth === width || frame.clientWidth === 0) return;
    // Only the original knows how high the frame is at the new width.
    showOriginal(original);
    showCopy(original);
    paint();
  });
  resized.observe(frame);

  return {
    seek(time) {
      shown = time;
      paint();
    },
    close() {
      resized.disconnect();
      showOriginal(original);
      frame.scrollLeft = scrolled;
    },
  };
}

import { progress } from "./easing.ts";
import { svgElement } from "./svg.ts";

type Look = {
  x?: number;
  y: number;
  size: number;
  mono?: boolean;
  middle?: boolean;
  weight?: number;
  /** A colour token of the blog, such as `--sky`. */
  colour?: string;
};

/** Writes one line on a moving part. */
export function letter(parent: SVGElement, words: string, look: Look): SVGTextElement {
  const { x = 0, y, size, mono = false, middle = false, weight = 600, colour = "--ink" } = look;
  const text = svgElement("text", { x, y }, parent);
  text.textContent = words;
  text.style.font = `${weight} ${size}px ${mono ? "var(--font-mono)" : "var(--font-body)"}`;
  text.style.fill = `var(${colour})`;
  text.style.textAnchor = middle ? "middle" : "start";
  return text;
}

/** Shows as much of a line as has been typed at `time`. */
export function typeOut(text: SVGTextElement, words: string, time: number, start: number, perSecond = 24): void {
  const share = progress(time, start, words.length / perSecond);
  text.textContent = words.slice(0, Math.floor(share * words.length));
}

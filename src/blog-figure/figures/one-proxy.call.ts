import { easeInOut, isStepping, lerp, overshoot, progress } from "../easing.ts";
import { keyFob } from "../key.ts";
import { letter, typeOut } from "../lettering.ts";
import { hide, place } from "../place.ts";
import { travel } from "../route.ts";
import { paperSlip } from "../slip.ts";
import { slam } from "../stamp.ts";
import { svgElement } from "../svg.ts";
import { tickSeal } from "../tick.ts";
import { call, callLegs } from "./one-proxy.beats.ts";

const KEY_FLIGHT = 0.55;
const TOKEN_FALL = 0.5;

/** The slip that the whole story follows. It carries everything the call has been given so far. */
export function drawCall(parent: SVGGElement): (time: number) => void {
  const slip = paperSlip(parent, 134, 62);
  const question = svgElement("g", {}, slip);
  const asked = [
    { words: "Which tickets", start: call.question, text: letter(question, "", { x: -57, y: -7, size: 14.5 }) },
    {
      words: "are still open?",
      start: call.question + 0.55,
      text: letter(question, "", { x: -57, y: 12, size: 14.5 }),
    },
  ];
  const typed = [
    { words: "ticket list", start: call.command, text: letter(slip, "", { x: -57, y: -6, size: 12.5, mono: true }) },
    { words: "--open", start: call.command + 0.45, text: letter(slip, "", { x: -57, y: 11, size: 12.5, mono: true }) },
  ];
  const token = tokenTag(slip);
  const ticks = [
    { seal: tickSeal(slip), spot: { x: 30, y: 25, turn: -12 }, lands: call.scopeTick },
    { seal: tickSeal(slip), spot: { x: 58, y: 23, turn: 9 }, lands: call.methodTick },
  ];
  const key = keyFob(slip);
  const landings = [call.scopeTick, call.methodTick, call.key + KEY_FLIGHT];

  return (time) => {
    const size = progress(time, call.born, 0.5, overshoot);
    if (time <= call.born || time >= call.gone) return hide(slip);
    const { x, y, scale } = travel(callLegs, time);
    // Paper leans into its way and shakes when something lands on it.
    const speed = isStepping() ? 0 : x - travel(callLegs, time - 0.07).x;
    const shake = landings.reduce((sum, landing) => sum + shakeAfter(time - landing), 0);
    const turn = -1.6 + Math.min(Math.max(speed * 1.1, -9), 9) + shake;
    place(slip, { x, y, turn, scale: scale * size, opacity: 1 - progress(time, call.gone - 0.25, 0.25) });

    question.style.opacity = String(1 - progress(time, call.command - 0.3, 0.3));
    for (const { words, start, text } of [...asked, ...typed]) typeOut(text, words, time, start);

    const fall = progress(time, call.key + KEY_FLIGHT, TOKEN_FALL);
    const pinned = progress(time, call.token, 0.45, overshoot);
    const opacity = time <= call.token ? 0 : 1 - fall;
    place(token, { x: -34, y: lerp(60, 31, pinned) + fall ** 2 * 60, turn: -4 + fall * 30, opacity });

    for (const { seal, spot, lands } of ticks) slam(seal, spot, time, lands);

    const flight = progress(time, call.key, KEY_FLIGHT, easeInOut);
    place(key, {
      x: lerp(150, -40, flight),
      y: lerp(0, 30, flight) - 40 * Math.sin(Math.PI * flight),
      turn: lerp(-140, -8, flight),
      scale: lerp(1.6, 1.15, flight),
      opacity: progress(time, call.key, 0.1),
    });
  };
}

function shakeAfter(seconds: number): number {
  return seconds < 0 || isStepping() ? 0 : 3.2 * Math.exp(-seconds * 8) * Math.cos(seconds * 26);
}

function tokenTag(parent: SVGGElement): SVGGElement {
  const tag = svgElement("g", {}, parent);
  const pill = svgElement("rect", { x: -28, y: -9, width: 56, height: 18, rx: 9 }, tag);
  pill.style.fill = "var(--sky-soft)";
  pill.style.stroke = "var(--sky)";
  pill.style.strokeWidth = "1.4";
  letter(tag, "token", { y: 4, size: 11, weight: 700, middle: true, colour: "--sky" });
  return tag;
}

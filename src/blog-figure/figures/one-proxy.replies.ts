import { progress } from "../easing.ts";
import { letter } from "../lettering.ts";
import { hide, place } from "../place.ts";
import { travel } from "../route.ts";
import { paperSlip } from "../slip.ts";
import { svgElement } from "../svg.ts";
import { firstReply, reply } from "./one-proxy.beats.ts";

const rows = [
  { name: "Name", raw: "Mei Tan", clean: "<PERSON>" },
  { name: "Email", raw: "mei@mail.test", clean: "<EMAIL>" },
  { name: "Phone", raw: "555 0142", clean: "<PHONE>" },
];

/** Both replies come out from under the box "Company systems", so nothing of them shows where that box is. */
export function drawReplies(parent: SVGGElement, id: string): (time: number) => void {
  const clip = svgElement("clipPath", { id }, svgElement("defs", {}, parent));
  svgElement("rect", { x: 0, y: 481, width: 1300, height: 400 }, clip);
  svgElement("rect", { x: 0, y: 0, width: 900, height: 481 }, clip);
  const below = svgElement("g", { "clip-path": `url(#${id})` }, parent);
  const first = paperSlip(below, 104, 46);
  letter(first, "reply", { y: 6, size: 18, mono: true, middle: true });
  const full = fullReply(below);

  return (time) => {
    const { leg } = firstReply;
    if (time <= leg.at || time >= firstReply.gone) hide(first);
    else place(first, { ...travel([leg], time), opacity: 1 - progress(time, firstReply.gone - 0.3, 0.3) });

    const start = reply.legs[0]?.at ?? 0;
    if (time <= start || time >= reply.gone) return hide(full.slip);
    place(full.slip, { ...travel(reply.legs, time), opacity: 1 - progress(time, reply.gone - 0.3, 0.3) });
    const clean = time >= reply.scrubbed[0];
    full.raw.style.display = clean ? "none" : "";
    full.clean.style.display = clean ? "" : "none";
  };
}

function fullReply(parent: SVGGElement) {
  const slip = paperSlip(parent, 150, 84);
  const raw = svgElement("g", {}, slip);
  const clean = svgElement("g", {}, slip);
  rows.forEach((row, index) => {
    const y = -17 + index * 23;
    letter(slip, row.name, { x: -66, y, size: 11, colour: "--ink-3" });
    letter(raw, row.raw, { x: -28, y, size: 12.5 });
    const width = row.clean.length * 7.6 + 9;
    const mark = svgElement("rect", { x: -31, y: y - 12.5, width, height: 17, rx: 4 }, clean);
    mark.style.fill = "var(--ok-soft)";
    mark.style.stroke = "var(--ok)";
    mark.style.strokeWidth = "1.1";
    letter(clean, row.clean, { x: -26.5, y, size: 12, mono: true, colour: "--ok" });
  });
  return { slip, raw, clean };
}

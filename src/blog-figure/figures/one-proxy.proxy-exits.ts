import { isStepping, lerp, linear, overshoot, progress } from "../easing.ts";
import { leasedKey } from "../key.ts";
import { letter } from "../lettering.ts";
import { hide, place } from "../place.ts";
import { travel } from "../route.ts";
import { paperSlip } from "../slip.ts";
import { rubberStamp, slam } from "../stamp.ts";
import { denials, leases, onwardCalls } from "./one-proxy.beats.ts";

/** Left of the box "Denied". */
const DENIED = { x: 612, y: 434 };
/** Inside the box "LLM gateway", left of its text. */
const LEASE = { x: 1004, y: 434 };
const FLIGHT = 0.35;
const FALL = 0.7;

/** Calls on their way from the proxy to a system. */
export function drawOnwardCalls(parent: SVGGElement): (time: number) => void {
  const slips = onwardCalls.map(({ words, legs }) => {
    const slip = paperSlip(parent, 84, 40);
    letter(slip, words, { y: 6, size: 15, mono: true, middle: true });
    return { slip, legs, from: legs[0].at, to: legs[1].at + legs[1].seconds };
  });
  return (time) => {
    for (const { slip, legs, from, to } of slips) {
      if (time <= from || time >= to) {
        hide(slip);
        continue;
      }
      const { scale, ...spot } = travel(legs, time);
      const grown = lerp(0.3, 0.85, progress(time, from, 0.35, overshoot));
      place(slip, { ...spot, scale: scale * grown, opacity: 1 - progress(time, to - 0.2, 0.2) });
    }
  };
}

/** The keys of the gateway: one runs out and drops, the next one comes. */
export function drawLeases(parent: SVGGElement): (time: number) => void {
  const keys = [
    { ...leasedKey(parent), from: leases.first, runs: leases.runs, seconds: leases.out - leases.runs },
    { ...leasedKey(parent), from: leases.second, runs: leases.second + 0.3, seconds: leases.out - leases.runs },
  ];
  return (time) => {
    keys.forEach(({ group, showLease, from, runs, seconds }, index) => {
      if (time <= from || time >= leases.gone) {
        hide(group);
        return;
      }
      const drop = index === 0 ? progress(time, leases.out, 0.4) : 0;
      const scale = 0.85 * progress(time, from, 0.35, overshoot);
      place(group, { x: LEASE.x, y: LEASE.y + 50 * drop ** 2, turn: 40 * drop, scale, opacity: 1 - drop });
      // In steps the ring is full until the lease is out, then empty.
      const left = isStepping() ? Number(time < runs + seconds) : 1 - progress(time, runs, seconds, linear);
      showLease(left);
    });
  };
}

/** Calls that end at the proxy. */
export function drawDenials(parent: SVGGElement): (time: number) => void {
  const slips = denials.map(({ words, lands, stamped }, index) => {
    const slip = paperSlip(parent, 100, 62);
    letter(slip, words, { y: -8, size: 16, mono: true, middle: true });
    return { slip, stamp: rubberStamp(slip, "DENIED"), lands, stamped, side: index % 2 === 0 ? -1 : 1 };
  });
  return (time) => {
    for (const { slip, stamp, lands, stamped, side } of slips) {
      const falling = Math.max(0, time - stamped - 0.3);
      if (time <= lands - FLIGHT || falling >= FALL) {
        hide(slip);
        continue;
      }
      const flight = progress(time, lands - FLIGHT, FLIGHT, (share) => share ** 2);
      // In steps a stamped slip stays where it is until it goes.
      const fallen = isStepping() ? 0 : falling;
      place(slip, {
        x: lerp(DENIED.x - 150, DENIED.x, flight) - 80 * fallen,
        y: DENIED.y + 500 * fallen ** 2,
        turn: lerp(-5, 2, flight) + 55 * fallen * side,
      });
      slam(stamp, { x: 0, y: 13, turn: -6 }, time, stamped);
    }
  };
}

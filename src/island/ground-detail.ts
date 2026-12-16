import type { Scatter } from "./scatter";
import { createRandom, TAU } from "./shapes";
import {
  AREA,
  type Claim,
  groundAt,
  HALF_ROAD,
  isFree,
  LAKE,
  roadRadius,
  rockTufts,
} from "./terrain";

/** Pebbles and grass tufts along both road edges, on their own seed so the layout stays put. */
export function roadEdges(scatter: Scatter) {
  const random = createRandom(913);
  for (let i = 0; i < 420; i++) {
    const a = random.next() * TAU;
    const side = random.next() < 0.5 ? -1 : 1;
    const r = roadRadius(a) + side * (HALF_ROAD + 0.1 + random.next() * 0.5);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < 3.5) continue;
    const y = groundAt(x, z);
    if (i % 3) {
      const s = 0.05 + random.next() * 0.07;
      scatter.put(
        "pebble",
        [x, y + s * 0.3, z],
        [s, s * 0.8, s],
        random.pick([0xd9c6b4, 0xc9b3a6, 0xe8d8c4, 0xb9a5b5]),
        random.next() * TAU,
      );
    } else
      scatter.put(
        "tuft",
        [x, y, z],
        [0.08, 0.22 + random.next() * 0.2, 0.08],
        random.pick([0x74c655, 0x5fb351, 0x8fd16b]),
        random.next(),
      );
  }
}

/** A few boulder groups near the rim, where the camera sees them up close. */
const boulders = [
  [AREA.lake - 0.42, 15.4],
  [AREA.meadow + 0.27, 15.7],
  [AREA.village + 0.72, 15.5],
  [AREA.garden + 0.62, 15.6],
] as const;

export function boulderGroups(claims: readonly Claim[], scatter: Scatter) {
  const random = createRandom(5151);
  for (const [angle, radius] of boulders) {
    for (let k = 0; k < 3; k++) {
      const a = angle + (random.next() - 0.5) * 0.09;
      const r = radius + (random.next() - 0.5) * 0.7;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!isFree(claims, x, z)) continue;
      const s = (k === 0 ? 0.62 : 0.3) + random.next() * 0.25;
      scatter.put(
        "rock",
        [x, groundAt(x, z) + s * 0.3, z],
        [s, s * 0.85, s],
        random.pick([0xb3a7c2, 0xa69cb8, 0xc2b8cc]),
        random.next() * TAU,
      );
      rockTufts(scatter, random, x, z, s);
    }
  }
}

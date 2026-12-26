/** Tells the sand of the road from the grass beside it. */
import { MathUtils } from "three";

/** Metres to either side of the road's edge over which sand turns to grass. */
const EDGE = 0.4;

/** How much of the ground at a place is sand: 1 on the road, 0 on the grass. */
export function createRoadSand({
  line,
  half,
}: {
  line: readonly (readonly number[])[];
  half: number;
}): (x: number, z: number) => number {
  const pieces = line.map(([ax = 0, , az = 0], i) => {
    const [bx = 0, , bz = 0] = line[(i + 1) % line.length] ?? [];
    return { ax, az, east: bx - ax, south: bz - az };
  });
  return (x, z) => {
    let nearest = Number.POSITIVE_INFINITY;
    for (const { ax, az, east, south } of pieces) {
      const along =
        ((x - ax) * east + (z - az) * south) / (east ** 2 + south ** 2);
      const share = MathUtils.clamp(along, 0, 1);
      nearest = Math.min(
        nearest,
        Math.hypot(x - ax - east * share, z - az - south * share),
      );
    }
    return 1 - MathUtils.smoothstep(nearest, half - EDGE, half + EDGE);
  };
}

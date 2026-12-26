import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layout from "../../../public/scene/land/layout.json" with {
  type: "json",
};
import { besidePath, createClosedPath } from "../characters/closed-path";
import { createDriveMap } from "./drive-map";

const line = layout.road.line as [number, number, number][];
const map = createDriveMap(
  JSON.parse(readFileSync("public/scene/land/drive-map.json", "utf8")),
  line,
);

/** As in src/scene/characters/ride.ts and art/check-ride.py. */
const LANE = 0.38;
/**
 * The rider seen from above, from his real mesh, in stretches of 20 cm from 1.4 m behind his middle to 1.4 m ahead: how
 * far he reaches to the right and to the left.
 */
const OUTLINE = [
  [0.27, 0.27],
  [0.25, 0.25],
  [0.25, 0.25],
  [0.92, 0.42],
  [1.19, 0.41],
  [1.25, 0.48],
  [1.26, 0.47],
  [1.25, 0.49],
  [1.04, 0.52],
  [1.0, 0.49],
  [0.96, 0.26],
  [0.81, 0.28],
  [0.26, 0.3],
  [0, 0.15],
] as const;
/** A cell is closed as soon as anything reaches into it, so he may touch one by this much. */
const GRAZE = 0.02;

/** Metres from a place to the road's centre line. */
function offRoad(x: number, z: number): number {
  return Math.min(
    ...line.map(([ax, , az], i) => {
      const [bx, , bz] = line[(i + 1) % line.length] ?? [ax, 0, az];
      const [east, south] = [bx - ax, bz - az];
      const share = Math.min(
        1,
        Math.max(
          0,
          ((x - ax) * east + (z - az) * south) / (east ** 2 + south ** 2),
        ),
      );
      return Math.hypot(x - ax - east * share, z - az - south * share);
    }),
  );
}

/** The same places on every run. */
function random(seed: number) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

describe("drive map", () => {
  it("is open along the rider's lane for his whole outline", () => {
    const lane = besidePath(createClosedPath(line.map((p) => [...p])), LANE);
    const shut: string[] = [];
    for (let distance = 0; distance < lane.length; distance += 0.25) {
      const { position, heading } = lane.at(distance);
      for (const [stretch, [right, left]] of OUTLINE.entries())
        for (const ahead of [GRAZE, 0.1, 0.2 - GRAZE])
          for (let aside = GRAZE - right; aside <= left - GRAZE; aside += 0.1) {
            const spot = new Vector3(aside, 0, stretch * 0.2 - 1.4 + ahead)
              .applyAxisAngle(new Vector3(0, 1, 0), heading)
              .add(position);
            if (map.closedAt(spot.x, spot.z))
              shut.push(`${spot.x.toFixed(2)}, ${spot.z.toFixed(2)}`);
          }
    }
    expect(shut).toEqual([]);
  });

  it.each(["pond", "great-tree", "cafe"] as const)(
    "is closed at the %s",
    (name) => {
      const [x = 0, , z = 0] = layout.places[name].at;
      expect(map.closedAt(x, z)).toBe(true);
      expect(map.roomAt(x, z).metres).toBeLessThan(0);
    },
  );

  it("is closed at every lamp post and beyond the rim", () => {
    for (const { at } of layout.lamps) {
      const [x = 0, , z = 0] = at;
      expect(map.closedAt(x, z), `lamp at ${x}, ${z}`).toBe(true);
    }
    const centre = [0, 1].map(
      (axis) =>
        layout.road.line.reduce((sum, p) => sum + (p[axis * 2] ?? 0), 0) /
        line.length,
    );
    const [cx = 0, cz = 0] = centre;
    for (const [x = 0, , z = 0] of layout.rim) {
      const out = 1 + 0.5 / Math.hypot(x - cx, z - cz);
      expect(map.closedAt(cx + (x - cx) * out, cz + (z - cz) * out)).toBe(true);
    }
    expect(map.closedAt(500, 500)).toBe(true);
  });

  it("has the ground of the road within 5 cm", () => {
    for (const [x, y, z] of line)
      expect(Math.abs(map.groundAt(x, z).y - y)).toBeLessThanOrEqual(0.05);
  });

  it("slopes the way the ground rises", () => {
    for (const [x, , z] of line) {
      const { y, dx, dz } = map.groundAt(x, z);
      expect(map.groundAt(x + 0.001, z + 0.001).y - y).toBeCloseTo(
        (dx + dz) * 0.001,
        4,
      );
    }
  });

  it("leads away from what is closed", () => {
    const [x = 0, , z = 0] = layout.lamps[1]?.at ?? [];
    const { metres, out } = map.roomAt(x + 0.3, z);
    expect(
      map.roomAt(x + 0.3 + out.x * 0.2, z + out.z * 0.2).metres,
    ).toBeGreaterThan(metres);
  });

  it("knows what takes a point, at its height", () => {
    const [x = 0, y = 0, z = 0] = layout.places.cafe.at;
    let walls = 0;
    for (let east = -3; east <= 3; east += 0.25)
      if (map.takenAt(x + east, y + 1, z)) walls++;
    expect(walls).toBeGreaterThan(0);
    const [rx, ry, rz] = line[0] ?? [0, 0, 0];
    expect(map.takenAt(rx, ry + 1, rz)).toBe(false);
  });

  it("has shade north of the cafe by day and sun on the open road", () => {
    expect(map.sunAt("day", 3, -4.5)).toBeLessThan(0.1);
    expect(
      map.sunAt("day", line[0]?.[0] ?? 0, line[0]?.[2] ?? 0),
    ).toBeGreaterThan(0.9);
  });

  it("leads round what it is told to keep off", () => {
    const next = random(3);
    let tried = 0;
    while (tried < 20) {
      let x = -25 + next() * 65;
      let z = -20 + next() * 65;
      if (map.roomAt(x, z).metres < 2 || offRoad(x, z) < 3) continue;
      const way = map.wayToRoad(x, z);
      if (!way) continue;
      tried++;
      const thing = { x: x + way.x * 1.5, z: z + way.z * 1.5, radius: 0.5 };
      const led = map.keepingOff([thing]);
      let nearest = Number.POSITIVE_INFINITY;
      for (let steps = 0; steps < 2000; steps++) {
        const on = led.wayToRoad(x, z);
        if (!on) break;
        x += on.x * 0.1;
        z += on.z * 0.1;
        nearest = Math.min(nearest, Math.hypot(x - thing.x, z - thing.z));
      }
      expect(nearest).toBeGreaterThan(thing.radius);
      expect(offRoad(x, z)).toBeLessThan(0.25 * Math.SQRT2);
    }
  });

  it("leads from any open place to the road through open places only", () => {
    const next = random(7);
    let tried = 0;
    while (tried < 200) {
      let x = -25 + next() * 65;
      let z = -20 + next() * 65;
      if (map.closedAt(x, z)) continue;
      tried++;
      const from = `from ${x.toFixed(2)}, ${z.toFixed(2)}`;
      for (let steps = 0; steps < 2000; steps++) {
        const way = map.wayToRoad(x, z);
        if (!way) break;
        x += way.x * 0.1;
        z += way.z * 0.1;
        expect(map.closedAt(x, z), from).toBe(false);
      }
      // The road starts the search cell by cell.
      expect(offRoad(x, z), from).toBeLessThan(0.25 * Math.SQRT2);
    }
  });
});

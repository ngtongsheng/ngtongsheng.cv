import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import layout from "../../../public/scene/land/layout.json" with {
  type: "json",
};
import { createDriveMap } from "./drive-map";
import { createRoadSand } from "./road-sand";
import {
  createScooter,
  outlineAt,
  type ScooterGround,
  type ScooterMotion,
  type ScooterPlace,
} from "./scooter";
import type { Steering } from "./steering";

const FRAME = 1 / 60;
const AHEAD: Steering = { ahead: 1, turn: 0 };
const BRAKE: Steering = { ahead: -1, turn: 0 };
const NOTHING: Steering = { ahead: 0, turn: 0 };
/** Metres that the outline may graze what is closed. */
const GRAZE = 0.01;

const line = layout.road.line as [number, number, number][];
const map = createDriveMap(
  JSON.parse(readFileSync("public/scene/land/drive-map.json", "utf8")),
  line,
);
const island: ScooterGround = {
  roomAt: map.roomAt,
  wayToRoad: map.wayToRoad,
  sandAt: createRoadSand(layout.road),
};
/** A sandy plain that ends at a wall in the east. */
const plain = (wall = Number.POSITIVE_INFINITY): ScooterGround => ({
  roomAt: (x) => ({ metres: wall - x, out: { x: -1, z: 0 } }),
  wayToRoad: () => undefined,
  sandAt: () => 1,
});

const still = { x: 0, z: 0, heading: 0, speed: 0, bend: 0 };
const start = (() => {
  const [[x, , z] = [0, 0, 0], [nextX, , nextZ] = [0, 0, 0]] = line;
  return { ...still, x, z, heading: Math.atan2(nextX - x, nextZ - z) };
})();

/** Seconds until `done`, at most 20. */
function secondsUntil(
  scooter: ReturnType<typeof createScooter>,
  steering: Steering,
  done: (motion: ScooterMotion) => boolean,
) {
  let seconds = 0;
  while (seconds < 20 && !done(scooter.motion)) {
    scooter.advance(FRAME, steering);
    seconds += FRAME;
  }
  return seconds;
}

function random(seed: number) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

/** Metres that he gets away from a place in six seconds, straight ahead or in reverse. */
function farthest(from: ScooterPlace) {
  return Math.max(
    ...[AHEAD, BRAKE].map((way) => {
      const scooter = createScooter(island, { ...from, speed: 0, bend: 0 });
      scooter.advance(6, way);
      const { x, z } = scooter.motion;
      return Math.hypot(x - from.x, z - from.z);
    }),
  );
}

const isOpen = (place: ScooterPlace) =>
  outlineAt(place).every(
    ({ x, z, radius }) => map.roomAt(x, z).metres > radius - GRAZE,
  );

describe("createScooter", () => {
  it("reaches full speed in about two seconds, on grass a lower one", () => {
    const scooter = createScooter(plain(), still);
    const seconds = secondsUntil(scooter, AHEAD, ({ speed }) => speed > 6.7);
    expect(seconds).toBeGreaterThan(1.5);
    expect(seconds).toBeLessThan(2.3);
    scooter.advance(5, AHEAD);
    expect(scooter.motion.speed).toBeCloseTo(7, 1);
    const onGrass = createScooter({ ...plain(), sandAt: () => 0 }, still);
    onGrass.advance(5, AHEAD);
    expect(onGrass.motion.speed).toBeCloseTo(4.5, 1);
  });

  it("brakes within a second, rolls out in about three, and backs up only after a stop", () => {
    const fast = { ...still, speed: 7 };
    const stopped = ({ speed }: ScooterMotion) => speed <= 0;
    expect(
      secondsUntil(createScooter(plain(), fast), BRAKE, stopped),
    ).toBeLessThan(1);
    const rolling = secondsUntil(
      createScooter(plain(), fast),
      NOTHING,
      stopped,
    );
    expect(rolling).toBeGreaterThan(2.5);
    expect(rolling).toBeLessThan(3.5);
    const scooter = createScooter(plain(), fast);
    scooter.advance(5, BRAKE);
    expect(scooter.motion.speed).toBeCloseTo(-1.5, 1);
  });

  it("turns tightly when slow and wider when fast", () => {
    const radiusAt = (speed: number) => {
      const scooter = createScooter(plain(), { ...still, speed });
      for (let frame = 0; frame < 60; frame++)
        scooter.advance(FRAME, {
          ahead: scooter.motion.speed < speed ? 1 : 0,
          turn: 1,
        });
      return 1 / scooter.motion.bend;
    };
    expect(radiusAt(0.5)).toBeGreaterThan(1.8);
    expect(radiusAt(0.5)).toBeLessThan(2.3);
    expect(radiusAt(4.5)).toBeGreaterThan(4);
  });

  it.each([15, 40, 70])(
    "slides on along a wall that it meets at %i degrees",
    (degrees) => {
      const scooter = createScooter(plain(3), {
        ...still,
        heading: (degrees * Math.PI) / 180,
      });
      for (let frame = 0; frame < 240; frame++) {
        scooter.advance(FRAME, AHEAD);
        for (const { x, radius } of outlineAt(scooter.motion))
          expect(x + radius).toBeLessThan(3 + GRAZE);
      }
      const { z, speed } = scooter.motion;
      scooter.advance(1, AHEAD);
      expect(speed).toBeGreaterThan(2);
      expect(scooter.motion.z - z).toBeGreaterThan(2);
    },
  );

  it("stops head-on and backs away", () => {
    const scooter = createScooter(plain(3), { ...still, heading: Math.PI / 2 });
    scooter.advance(4, AHEAD);
    expect(Math.abs(scooter.motion.speed)).toBeLessThan(0.1);
    const { x } = scooter.motion;
    scooter.advance(2, BRAKE);
    expect(scooter.motion.x).toBeLessThan(x - 1);
  });

  it("drives the same path at 30 and at 120 frames a second", () => {
    const paths = [30, 120].map((rate) => {
      const scooter = createScooter(island, start);
      const next = random(3);
      const path: ScooterPlace[] = [];
      for (let part = 0; part < 60; part++) {
        const steering = { ahead: 1, turn: Math.round(next() * 2 - 1) };
        for (let frame = 0; frame < rate / 2; frame++)
          scooter.advance(1 / rate, steering);
        path.push(scooter.motion);
      }
      return path;
    });
    for (const [i, { x, z }] of (paths[0] ?? []).entries()) {
      const other = paths[1]?.[i] ?? still;
      expect(Math.hypot(x - other.x, z - other.z)).toBeLessThan(0.2);
    }
  });

  // Narrow places where he once was wedged for good.
  it.each([
    [-6.67, 22.61, -0.85],
    [-7.37, 22.96, -3.4],
    [11.86, 34.1, -2.52],
    [28.76, 17.76, -0.84],
  ])("gets out from between things at %d, %d", (x, z, heading) => {
    expect(farthest({ x, z, heading })).toBeGreaterThan(1);
  });

  it("stays in the open and never gets stuck in ten minutes of random steering", () => {
    const scooter = createScooter(island, start);
    const next = random(11);
    const cells = new Set<string>();
    const pick = () => Math.round(next() * 2 - 1);
    let steering = AHEAD;
    for (let frame = 0; frame < 600 * 60; frame++) {
      // Mostly ahead, or he would hardly get anywhere.
      if (frame % 30 === 0)
        steering = { ahead: next() < 0.7 ? 1 : pick(), turn: pick() };
      scooter.advance(FRAME, steering);
      const { motion } = scooter;
      expect(isOpen(motion), JSON.stringify(motion)).toBe(true);
      cells.add(`${Math.round(motion.x / 4)} ${Math.round(motion.z / 4)}`);
      if (frame % 300 === 0)
        expect(farthest(motion), JSON.stringify(motion)).toBeGreaterThan(1);
    }
    // He has been all over the place, not round and round in one corner.
    expect(cells.size).toBeGreaterThan(40);
  });
});

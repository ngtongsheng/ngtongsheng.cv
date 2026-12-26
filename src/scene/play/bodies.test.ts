/** The scooter among people and animals, on the real island. */
import { describe, expect, it } from "vitest";
import { BODY, stillBody } from "../characters/body";
import { fits, ground, map, openPlaces, random } from "./island-for-tests";
import { createScooter, outlineAt, type ScooterPlace } from "./scooter";

const FRAME = 1 / 60;
const AHEAD = { ahead: 1, turn: 0 };

/** Metres between his outline and a body, negative where they overlap. */
const gap = (place: ScooterPlace, x: number, z: number, radius: number) =>
  Math.min(
    ...outlineAt(place).map(
      (circle) =>
        Math.hypot(circle.x - x, circle.z - z) - circle.radius - radius,
    ),
  );

/** Metres that he gets away from a place by the best of holding one thing for three seconds. */
function escapes(from: ScooterPlace, bodies: ReturnType<typeof stillBody>[]) {
  return Math.max(
    ...[-1, 1].flatMap((ahead) =>
      [-1, 0, 1].map((turn) => {
        const scooter = createScooter(ground, {
          ...from,
          speed: 0,
          bend: 0,
        });
        let far = 0;
        for (let passed = 0; passed < 3; passed += FRAME) {
          scooter.advance(FRAME, { ahead, turn }, bodies);
          const { x, z } = scooter.motion;
          far = Math.max(far, Math.hypot(x - from.x, z - from.z));
        }
        return far;
      }),
    ),
  );
}

describe("bodies in the scooter's way", () => {
  it("stops him", () => {
    const plain = {
      roomAt: () => ({ metres: 9, out: { x: 0, z: 0 } }),
      wayToRoad: () => undefined,
      sandAt: () => 1,
    };
    const sheep = stillBody([0, 0, 6], BODY.sheep);
    const scooter = createScooter(plain, {
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      bend: 0,
    });
    for (let passed = 0; passed < 4; passed += FRAME) {
      scooter.advance(FRAME, AHEAD, [sheep]);
      expect(gap(scooter.motion, 0, 6, BODY.sheep)).toBeGreaterThan(-0.02);
    }
  });

  it("never holds him fast against a wall", () => {
    const next = random(11);
    let tried = 0;
    for (const place of openPlaces(6000, next)) {
      // Close to a wall, with a sheep on the other side of him.
      const wall = map.roomAt(place.x, place.z);
      if (wall.metres > 1.3) continue;
      const sheep = stillBody(
        [place.x + wall.out.x * 1.2, 0, place.z + wall.out.z * 1.2],
        BODY.sheep,
      );
      if (gap(place, sheep.x, sheep.z, sheep.radius) < 0) continue;
      tried++;
      expect(fits(place)).toBe(true);
      // As far as without the sheep, or a length at least.
      expect(escapes(place, [sheep]), JSON.stringify(place)).toBeGreaterThan(
        Math.min(1, escapes(place, [])),
      );
      if (tried === 150) break;
    }
    expect(tried).toBe(150);
  });

  it("lets him go from one that has walked into him", () => {
    const next = random(5);
    for (const place of openPlaces(50, next)) {
      const cat = stillBody([place.x, 0, place.z], BODY.cat);
      expect(escapes(place, [cat])).toBeGreaterThan(
        Math.min(1, escapes(place, [])),
      );
    }
  });
});

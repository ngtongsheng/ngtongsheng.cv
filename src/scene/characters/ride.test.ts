import { readFile } from "node:fs/promises";
import type { Object3D } from "three";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import day from "../../../public/scene/corner/day.json" with { type: "json" };
import layout from "../../../public/scene/land/layout.json" with {
  type: "json",
};
import { nodeNamed } from "../static-parts";
import { modelIn } from "../unpack-model";
import { shortTurn } from "./closed-path";
import { createRide, parseRoad, type Ride } from "./ride";
import { WHEEL_RADIUS } from "./rider-rig";

const FRAME = 1 / 60;
/** Metres per second while no answer streams. */
const SPEED = 6;
const road = parseRoad(layout);
let file: Buffer<ArrayBuffer>;
let rider: Object3D;
let ride: Ride;

beforeAll(async () => {
  file = await readFile(`public/scene/corner/${day.files.model.file}`);
});

beforeEach(async () => {
  rider = nodeNamed(await modelIn(new Response(file)), "rider");
  ride = createRide(rider, road);
});

/** Metres between the middle of the road and a point. */
function offCentre(point: { x: number; z: number }) {
  let nearest = Number.POSITIVE_INFINITY;
  for (let along = 0; along < road.length; along += 0.1) {
    const { position } = road.at(along);
    nearest = Math.min(
      nearest,
      Math.hypot(position.x - point.x, position.z - point.z),
    );
  }
  return nearest;
}

describe("createRide", () => {
  it("rides at full speed from the first frame, on the lane beside its place in the model", async () => {
    const model = nodeNamed(await modelIn(new Response(file)), "rider");
    const start = rider.position.clone();
    expect(start.distanceTo(model.position)).toBeLessThan(1.5);
    ride.update(0, FRAME, 0);
    expect(rider.position.distanceTo(start) / FRAME).toBeCloseTo(SPEED, 0);
  });

  it("drives once around without a jump, facing where it goes, wheels rolling by the distance", () => {
    const wheel = nodeNamed(rider, "rider-wheel-rear");
    const radius = WHEEL_RADIUS * rider.scale.x;
    const start = rider.position.clone();
    // The first frame turns it from how it stood into the lane.
    ride.update(0, FRAME, 0);
    let time = FRAME;
    let driven = SPEED * FRAME;
    while (driven < ride.lap) {
      const before = {
        position: rider.position.clone(),
        heading: rider.rotation.y,
        roll: wheel.rotation.x,
      };
      time += FRAME;
      ride.update(time, FRAME, 0);
      const step = rider.position.clone().sub(before.position);
      const moved = step.length();
      driven += moved;
      expect(moved).toBeLessThan(1.05 * SPEED * FRAME);
      expect(wheel.rotation.x - before.roll).toBeCloseTo(moved / radius, 6);
      expect(
        Math.abs(shortTurn(rider.rotation.y - before.heading)),
      ).toBeLessThan(0.1);
      const heading = Math.atan2(step.x, step.z);
      expect(Math.abs(shortTurn(rider.rotation.y - heading))).toBeLessThan(
        0.12,
      );
      expect(moved / FRAME).toBeCloseTo(SPEED, 0);
    }
    expect(time).toBeCloseTo(ride.lap / SPEED, 0);
    expect(rider.position.distanceTo(start)).toBeLessThan(0.3);
  });

  it("keeps all three wheels on the sand, all the way round", () => {
    const wheels = ["front", "rear", "sidecar"].map((name) =>
      nodeNamed(rider, `rider-wheel-${name}`),
    );
    for (let frame = 0; frame < 60 * 24; frame++) {
      ride.update(frame * FRAME, FRAME, 0);
      if (frame % 10) continue;
      rider.updateWorldMatrix(true, true);
      for (const wheel of wheels) {
        const at = wheel.getWorldPosition(rider.position.clone());
        expect(offCentre(at)).toBeLessThan(layout.road.half - 0.2);
      }
    }
  });

  it("rushes while an answer streams", () => {
    for (let frame = 0; frame < 600; frame++) ride.update(0, FRAME, 1);
    const before = rider.position.clone();
    ride.update(0, FRAME, 1);
    expect(rider.position.distanceTo(before) / FRAME).toBeCloseTo(
      1.8 * SPEED,
      0,
    );
  });
});

describe("parseRoad", () => {
  it("refuses a layout without a road", () => {
    expect(() => parseRoad({ seats: {} })).toThrow();
  });
});

import { readFile } from "node:fs/promises";
import type { Group, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import day from "../../../public/scene/corner/day.json" with { type: "json" };
import layout from "../../../public/scene/land/layout.json" with {
  type: "json",
};
import { OPENING } from "../glide";
import { gunzipped } from "../load-scene";
import { nodeNamed } from "../static-parts";
import { shortTurn } from "./closed-path";
import { createRide, parseRoad, type Ride, WHEEL_RADIUS } from "./ride";

const FRAME = 1 / 60;
const road = parseRoad(layout);
let corner: ArrayBuffer;
let rider: Object3D;
let ride: Ride;

beforeAll(async () => {
  const file = await readFile(`public/scene/corner/${day.files.model.file}`);
  corner = await gunzipped(new Response(file));
});

beforeEach(async () => {
  const { scene }: { scene: Group } = await new GLTFLoader().parseAsync(
    corner,
    "",
  );
  rider = nodeNamed(scene, "rider");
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
  it("starts exactly as the rider was parked", () => {
    const parked = {
      position: rider.position.clone(),
      turn: rider.quaternion.clone(),
      wheel: nodeNamed(rider, "rider-wheel-front").quaternion.clone(),
    };
    for (let frame = 0; frame < 60; frame++) ride.update(0, FRAME, 0);
    expect(rider.position.distanceTo(parked.position)).toBeLessThan(1e-6);
    expect(rider.quaternion.angleTo(parked.turn)).toBeLessThan(1e-6);
    expect(
      nodeNamed(rider, "rider-wheel-front").quaternion.angleTo(parked.wheel),
    ).toBeLessThan(1e-6);
  });

  it("drives in and is beside its parked spot when the opening lands", () => {
    const parked = rider.position.clone();
    const seconds = OPENING.rest + OPENING.glide;
    ride.driveIn(seconds);
    ride.update(0, FRAME, 0);
    expect(rider.position.distanceTo(parked)).toBeGreaterThan(10);
    for (let frame = 1; frame < seconds / FRAME; frame++)
      ride.update(frame * FRAME, FRAME, 0);
    expect(rider.position.distanceTo(parked)).toBeLessThan(1);
    const before = rider.position.clone();
    ride.update(seconds, FRAME, 0);
    expect(rider.position.distanceTo(before) / FRAME).toBeCloseTo(3, 0);
  });

  it("drives once around without a jump, facing where it goes, wheels rolling by the distance", () => {
    const wheel = nodeNamed(rider, "rider-wheel-rear");
    const radius = WHEEL_RADIUS * rider.scale.x;
    const parked = rider.position.clone();
    let time = 0;
    let driven = 0;
    let steady = 0;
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
      expect(moved).toBeLessThan(3.2 * FRAME);
      expect(wheel.rotation.x - before.roll).toBeCloseTo(moved / radius, 6);
      expect(
        Math.abs(shortTurn(rider.rotation.y - before.heading)),
      ).toBeLessThan(0.05);
      if (driven < 0.5) continue;
      const heading = Math.atan2(step.x, step.z);
      expect(Math.abs(shortTurn(rider.rotation.y - heading))).toBeLessThan(
        0.12,
      );
      if (driven > 10) {
        steady += 1;
        expect(moved / FRAME).toBeCloseTo(3, 0);
      }
    }
    expect(steady).toBeGreaterThan(0);
    expect(time).toBeCloseTo(ride.lap / 3, -1);
    expect(rider.position.distanceTo(parked)).toBeLessThan(0.3);
  });

  it("keeps all three wheels on the sand, all the way round", () => {
    const wheels = ["front", "rear", "sidecar"].map((name) =>
      nodeNamed(rider, `rider-wheel-${name}`),
    );
    for (let frame = 0; frame < 60 * 48; frame++) {
      ride.update(frame * FRAME, FRAME, 0);
      if (frame % 20) continue;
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
    expect(rider.position.distanceTo(before) / FRAME).toBeCloseTo(5.4, 0);
  });
});

describe("parseRoad", () => {
  it("refuses a layout without a road", () => {
    expect(() => parseRoad({ seats: {} })).toThrow();
  });
});

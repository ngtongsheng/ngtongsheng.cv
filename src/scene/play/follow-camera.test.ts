import { MathUtils, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { Shot } from "../camera";
import type { RigPose } from "../characters/rider-rig";
import { createFollowCamera } from "./follow-camera";
import {
  fits,
  ground,
  lane,
  map,
  openPlaces,
  random,
} from "./island-for-tests";
import type { Look } from "./look-around";
import { createScooter, type ScooterMotion } from "./scooter";
import type { Steering } from "./steering";

const FRAME = 1 / 60;
const USUAL: Look = { round: 0, up: 0, distance: 7.5 };
/** The head that the camera keeps its distance from is this far above the ground. */
const HEAD = 1.9;

function poseOf({ x, z, heading, speed, bend }: ScooterMotion): RigPose {
  const position = new Vector3(x, map.groundAt(x, z).y, z);
  return { position, heading, pitch: 0, roll: 0, speed, bend };
}

/** Follows him and checks every frame. */
function watched(start: RigPose, look = USUAL) {
  const camera = createFollowCamera(map, start, look);
  const most = { step: 0, turn: 0, hidden: 0 };
  let before: Shot | null = null;
  let hidden = 0;
  const check = ({ position, heading }: RigPose) => {
    const shot = camera.shot(16 / 9);
    const { eye, target } = shot;
    const where = [position.x, position.z, heading]
      .map((n) => n.toFixed(2))
      .join(", ");
    if (map.takenAt(eye.x, eye.y, eye.z)) throw new Error(`inside at ${where}`);
    const above = eye.y - map.groundAt(eye.x, eye.z).y;
    if (above < 0.4) throw new Error(`${above} m up at ${where}`);
    const near = Math.hypot(
      eye.x - position.x,
      eye.y - position.y - HEAD,
      eye.z - position.z,
    );
    if (near < 1.95) throw new Error(`${near} m near at ${where}`);
    if (before) {
      const step = eye.distanceTo(before.eye);
      const turn = MathUtils.radToDeg(
        target.clone().sub(eye).angleTo(before.target.clone().sub(before.eye)),
      );
      most.step = Math.max(most.step, step);
      most.turn = Math.max(most.turn, turn);
    }
    before = shot;
    const head = position.clone().setY(position.y + HEAD);
    const spot = new Vector3();
    let blocked = false;
    for (let share = 0; share < 1; share += 0.03) {
      const { x, y, z } = spot.lerpVectors(head, eye, share);
      if (map.takenAt(x, y, z)) blocked = true;
    }
    hidden = blocked ? hidden + FRAME : 0;
    most.hidden = Math.max(most.hidden, hidden);
  };
  check(start);
  return {
    camera,
    most,
    follow(pose: RigPose) {
      camera.advance(FRAME, pose, look);
      check(pose);
    },
  };
}

describe("createFollowCamera", () => {
  it.each([1, -1])("keeps clear and calm over a lap, way %i", (way) => {
    const poseAt = (along: number): RigPose => {
      const { position, heading } = lane.at(along * way);
      return {
        position,
        heading: way > 0 ? heading : heading + Math.PI,
        pitch: 0,
        roll: 0,
        speed: 6,
        bend: 0,
      };
    };
    const { follow, most } = watched(poseAt(0));
    const frames = lane.length / 6 / FRAME;
    for (let frame = 1; frame < frames; frame++) {
      const pose = poseAt(frame * FRAME * 6);
      follow(pose);
    }
    expect(most.step).toBeLessThan(1);
    expect(most.turn).toBeLessThan(4);
  });

  it.each([
    { round: 0, up: 0, distance: 11 },
    { round: 1.6, up: 0.9, distance: 4 },
    { round: -2.8, up: -0.2, distance: 11 },
  ])("keeps out of things while the visitor looks around: %o", (look) => {
    const next = random(8);
    for (const place of openPlaces(60, next)) {
      const scooter = createScooter(ground, { ...place, speed: 0, bend: 0 });
      const { follow } = watched(poseOf(scooter.motion), look);
      for (let frame = 0; frame < 180; frame++) {
        scooter.advance(FRAME, { ahead: 1, turn: 0.3 });
        follow(poseOf(scooter.motion));
      }
    }
  });

  it("stays on its side of him while he backs up", () => {
    const start = poseOf({ x: 0, z: 0, heading: 0, speed: 0, bend: 0 });
    const flat = {
      groundAt: () => ({ y: 0, dx: 0, dz: 0 }),
      takenAt: () => false,
    };
    const camera = createFollowCamera(flat, start, USUAL);
    const turned = { ...start, heading: Math.PI / 2 };
    const side = () => camera.shot(1).eye.x - start.position.x;
    for (let frame = 0; frame < 60; frame++)
      camera.advance(FRAME, { ...turned, speed: -1 }, USUAL);
    expect(side()).toBeCloseTo(0);
    for (let frame = 0; frame < 60; frame++)
      camera.advance(FRAME, { ...turned, speed: 1 }, USUAL);
    expect(side()).toBeLessThan(-5);
  });

  it("does not come closer for a post that crosses the line", () => {
    const start = poseOf({ x: 0, z: 0, heading: 0, speed: 0, bend: 0 });
    let post = 9;
    const camera = createFollowCamera(
      {
        groundAt: () => ({ y: 0, dx: 0, dz: 0 }),
        takenAt: (x, _, z) =>
          Math.abs(x - post) < 0.13 && Math.abs(z + 3) < 0.13,
      },
      start,
      USUAL,
    );
    const away = () => camera.shot(1).focus;
    for (post = -1; post < 1; post += 0.06) camera.advance(FRAME, start, USUAL);
    expect(away()).toBeCloseTo(7.5);
    post = 0;
    for (let frame = 0; frame < 60; frame++)
      camera.advance(FRAME, start, USUAL);
    expect(away()).toBeLessThan(4);
  });

  it("keeps clear and calm wherever he drives", () => {
    const next = random(5);
    const worst = { step: 0, turn: 0, hidden: 0 };
    for (const place of openPlaces(300, next))
      for (let turned = 0; turned < 8; turned++) {
        const heading = place.heading + (turned * Math.PI) / 4;
        const start = { ...place, heading, speed: 0, bend: 0 };
        if (!fits(start)) continue;
        const scooter = createScooter(ground, start);
        const { follow, most } = watched(poseOf(start));
        let steering: Steering = { ahead: 1, turn: 0 };
        for (let frame = 1; frame <= 120; frame++) {
          if (frame % 40 === 0)
            steering = {
              ahead: next() < 0.8 ? 1 : -1,
              turn: Math.round(next() * 2 - 1),
            };
          scooter.advance(FRAME, steering);
          follow(poseOf(scooter.motion));
        }
        worst.step = Math.max(worst.step, most.step);
        worst.turn = Math.max(worst.turn, most.turn);
        worst.hidden = Math.max(worst.hidden, most.hidden);
      }
    expect(worst.step).toBeLessThan(1);
    expect(worst.turn).toBeLessThan(4);
    // He is never behind something for long.
    expect(worst.hidden).toBeLessThan(1.1);
  }, 180_000);
});

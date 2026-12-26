/** The cats that walk a closed path, and sit down for a moment now and then. */
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { Patch } from "./blob-shadows";
import { BODY, type Body, type Visitor } from "./body";
import { createHead, headFrame, swungTail } from "./cats";
import { type ClosedPath, createClosedPath } from "./closed-path";
import type { Flock } from "./flock";
import { footStep, legFrame } from "./legs";
import type { Stroll } from "./load-characters";
import { eased } from "./rider-rig";

const SIZE = 1.1;
/** Metres of one stride of a cat of size 1, and how high its paws go. */
export const STRIDE = 0.24;
const RAISE = 0.045;
/** Seconds to get going and to stop, and to sit down and get up. */
const EASE = 0.5;
const SETTLE = 0.8;
/** Nose up by this much, sitting: the rump then rests on the ground. */
const SAT = 0.66;

/** How far a stroller has walked, how much it is moving and how far it has sat down, both 0 to 1. */
export function strollAt(
  time: number,
  { speed, walk, rest }: Pick<Stroll, "speed" | "walk" | "rest">,
  size = SIZE,
) {
  // Whole strides, so that it stops with all four paws down.
  const far = Math.max(1, Math.round(walk / (STRIDE * size))) * STRIDE * size;
  const walking = far / speed + EASE;
  const period = walking + rest;
  const round = Math.floor(time / period);
  const u = time - round * period;
  let along = far;
  let pace = 0;
  if (u < EASE) {
    along = (speed * u * u) / (2 * EASE);
    pace = u / EASE;
  } else if (u < walking - EASE) {
    along = speed * (u - EASE / 2);
    pace = 1;
  } else if (u < walking) {
    along = far - (speed * (walking - u) ** 2) / (2 * EASE);
    pace = (walking - u) / EASE;
  }
  const sit =
    MathUtils.smoothstep(u, walking, walking + SETTLE) *
    (1 - MathUtils.smoothstep(u, period - SETTLE, period));
  return { distance: round * far + along, pace, sit };
}

/**
 * A cat stops when the next so many metres would take it nearer to him and this near: to a point beside his middle, toward
 * the sidecar. It stops and sets off again this quickly, per second.
 */
const WARY = { ahead: 0.45, metres: 1.15, side: 0.3, pace: 8 };

/** Whether a cat at `distance` of its path would walk into him. */
export function walksInto(
  path: ClosedPath,
  distance: number,
  { x, z, heading }: Visitor,
): boolean {
  const middle = {
    x: x - Math.cos(heading) * WARY.side,
    z: z + Math.sin(heading) * WARY.side,
  };
  const away = (along: number) => {
    const { position } = path.at(along);
    return Math.hypot(position.x - middle.x, position.z - middle.z);
  };
  const next = away(distance + WARY.ahead);
  return next < WARY.metres && next < away(distance);
}

const UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(0, 0, 1);
const RIGHT = new Vector3(1, 0, 0);

export function createStrollers(
  flock: Flock,
  places: (name: string) => Matrix4,
  strolls: Stroll[],
) {
  const hips = [0, 1, 2, 3].map((leg) =>
    new Vector3().setFromMatrixPosition(places(`walk-hip-${leg}`)),
  );
  const [first = new Vector3()] = hips;
  // The body tips about the line through the front hips.
  const pivot = new Vector3(0, first.y, first.z);
  const headPlace = places("walk-head");
  const neck = new Vector3().setFromMatrixPosition(headPlace);
  const stood = {
    at: new Vector3(),
    turn: new Quaternion(),
    size: new Vector3(),
  };
  places("walk-tail").decompose(stood.at, stood.turn, stood.size);
  const lain = { turn: new Quaternion(), size: new Vector3(1, 1, 1) };

  const cats = strolls.map((stroll, index) => ({
    stroll,
    path: createClosedPath(stroll.path),
    phase: index * 7.3,
    /** Seconds it has stood still for him, how much it is going and how far it has come. */
    lag: 0,
    going: 1,
    distance: strollAt(index * 7.3, stroll).distance,
    body: flock.copy("cat-walk", stroll.coat),
    head: createHead(flock, stroll.coat),
    tail: flock.copy("cat-tail", stroll.coat),
    legs: hips.map(() => flock.copy("cat-leg", stroll.coat)),
  }));
  const patches: Patch[] = cats.map(() => ({
    at: new Vector3(),
    size: [0.19 * SIZE, 0.32 * SIZE],
    turn: 0,
    strength: 0.85,
  }));

  const root = new Matrix4();
  const body = new Matrix4();
  const part = new Matrix4();
  const move = new Matrix4();
  const tilt = new Quaternion();
  const facing = new Euler(0, 0, 0, "YXZ");
  const scale = new Vector3(SIZE, SIZE, SIZE);
  const hip = new Vector3();
  const foot = new Vector3();
  const sat = new Vector3();
  const spot = new Vector3();
  const size = new Vector3();

  const bodies: Body[] = cats.map(() => ({
    x: 0,
    y: 0,
    z: 0,
    radius: BODY.cat,
  }));
  let last = 0;

  const update = (time: number, visitor: Visitor | null = null) => {
    const passed = Math.max(0, time - last);
    last = time;
    for (const [i, cat] of cats.entries()) {
      const { stroll, path, phase } = cat;
      const blocked =
        visitor !== null && walksInto(path, cat.distance, visitor);
      cat.going += ((blocked ? 0 : 1) - cat.going) * eased(passed, WARY.pace);
      cat.lag += passed * (1 - cat.going);
      const { distance, pace, sit } = strollAt(time + phase - cat.lag, stroll);
      cat.distance = distance;
      const { position, heading, slope } = path.at(distance);
      tilt.setFromEuler(facing.set(-Math.atan(slope), heading, 0));
      root.compose(position, tilt, scale);

      Object.assign(bodies[i] ?? {}, {
        x: position.x,
        y: position.y,
        z: position.z,
      });
      const strides = distance / SIZE;
      // Paws come down while it waits.
      const bob =
        Math.abs(Math.sin((strides / STRIDE) * Math.PI * 2)) *
        0.008 *
        pace *
        cat.going;
      body
        .copy(root)
        .multiply(move.makeTranslation(pivot.x, pivot.y + bob, pivot.z))
        .multiply(move.makeRotationX(-SAT * sit))
        .multiply(move.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
      cat.body.put(body);

      for (const [leg, rest] of hips.entries()) {
        const { ahead, lift } = footStep(leg, strides, STRIDE, RAISE);
        foot.set(rest.x, lift * cat.going, rest.z + ahead);
        hip.copy(rest);
        if (rest.z < pivot.z) {
          // The hips go down with the rump, and the hind paws come out beside it.
          hip
            .sub(pivot)
            .applyAxisAngle(RIGHT, -SAT * sit)
            .add(pivot);
          sat.set(rest.x * 1.6, 0.03, rest.z + 0.14);
          foot.lerp(sat, sit);
          hip.x *= 1 + sit * 0.4;
        }
        hip.y += bob;
        cat.legs[leg]?.put(
          part.multiplyMatrices(root, legFrame(move, hip, foot, rest.y)),
        );
      }

      // The head stays level on the neck, wherever the body takes it.
      spot.copy(neck).applyMatrix4(move.copy(root).invert().multiply(body));
      move.copy(headPlace).setPosition(spot);
      const look = Math.sin(time * 0.7 + phase) * (0.2 + sit * 0.45);
      headFrame(part, root, move, look, Math.sin(time * 0.9 + phase) * 0.05, 0);
      cat.head.put(part, (time + phase) % 4.3 < 0.13);

      spot.copy(stood.at).applyMatrix4(move.copy(root).invert().multiply(body));
      spot.y = Math.max(spot.y, 0.05);
      tilt.slerpQuaternions(stood.turn, lain.turn, sit);
      size.lerpVectors(stood.size, lain.size, sit);
      const sway = Math.sin(time * 2.1 + phase) * 0.22;
      // Side to side while it stands on end, round the body once it lies down.
      const axis = sit > 0.5 ? UP : AHEAD;
      const swing = sway * Math.abs(1 - 2 * sit);
      move.compose(spot, tilt, size);
      cat.tail.put(swungTail(part, root, move, axis, swing));

      const patch = patches[i];
      if (!patch) continue;
      patch.at.copy(position);
      patch.turn = heading;
    }
  };

  return { patches, bodies, update };
}

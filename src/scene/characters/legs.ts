/** Four-legged walking by distance: a planted foot stays where it is while the body passes over it. */
import { type Matrix4, Quaternion, Vector3 } from "three";

/** Share of a stride a foot spends on the ground. One foot is in the air at a time. */
const GROUNDED = 0.75;
/** Where in the stride each foot is: left front, right front, left back, right back. */
const BEAT = [0, 0.5, 0.75, 0.25] as const;

export interface Step {
  /** Metres ahead of the hip. */
  ahead: number;
  /** Metres off the ground. */
  lift: number;
}

/**
 * Foot `leg` (0 to 3) after walking `distance` metres. At a whole number of strides all four feet are on the
 * ground, so that is where to stop.
 */
export function footStep(
  leg: number,
  distance: number,
  stride: number,
  raise: number,
): Step {
  const phase = (((distance / stride + (BEAT[leg] ?? 0)) % 1) + 1) % 1;
  const reach = stride * GROUNDED;
  // On the ground it goes back as fast as the body goes forward.
  if (phase <= GROUNDED) return { ahead: reach / 2 - phase * stride, lift: 0 };
  const swing = (phase - GROUNDED) / (1 - GROUNDED);
  return {
    ahead: reach * (swing - 0.5),
    lift: Math.sin(swing * Math.PI) * raise,
  };
}

const DOWN = new Vector3(0, -1, 0);
const reachOut = new Vector3();
const swung = new Quaternion();
const sized = new Vector3();

/**
 * The frame of a leg that hangs `length` below its own origin, turned and stretched so that it goes from the hip to
 * the foot. Both points are in the animal's frame.
 */
export function legFrame(
  out: Matrix4,
  hip: Vector3,
  foot: Vector3,
  length: number,
): Matrix4 {
  reachOut.subVectors(foot, hip);
  const long = reachOut.length();
  swung.setFromUnitVectors(DOWN, reachOut.divideScalar(long));
  return out.compose(hip, swung, sized.set(1, long / length, 1));
}

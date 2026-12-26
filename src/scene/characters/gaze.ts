/** A head that turns to the rider when he comes near, and back again when he has gone. */
import { MathUtils } from "three";
import type { Visitor } from "./body";
import { shortTurn } from "./closed-path";
import { eased } from "./rider-rig";

/** Metres within which he is looked at, and the farthest a head turns for him. */
const NEAR = 4;
const MOST = MathUtils.degToRad(60);
/** Per second. */
const SOFT = 4;

export interface Gaze {
  /** From 0, about its own business, to 1, all eyes for him. */
  share: number;
  /** The turn of the head toward him, positive to its left. */
  yaw: number;
}

export function createGaze() {
  const gaze: Gaze = { share: 0, yaw: 0 };
  /** `facing` is the turn of the body that carries the head. */
  return (
    seconds: number,
    x: number,
    z: number,
    facing: number,
    visitor: Visitor | null,
  ): Readonly<Gaze> => {
    const near =
      visitor !== null && Math.hypot(visitor.x - x, visitor.z - z) < NEAR;
    const step = eased(seconds, SOFT);
    gaze.share += ((near ? 1 : 0) - gaze.share) * step;
    if (near) {
      const to = shortTurn(Math.atan2(visitor.x - x, visitor.z - z) - facing);
      gaze.yaw += (MathUtils.clamp(to, -MOST, MOST) - gaze.yaw) * step;
    }
    return gaze;
  };
}

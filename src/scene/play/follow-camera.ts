/** The camera behind the rider. It comes closer when something is between it and him. */
import { MathUtils, Vector3 } from "three";
import { type Shot, uprightShare } from "../camera";
import { shortTurn } from "../characters/closed-path";
import { eased, type RigPose } from "../characters/rider-rig";
import type { DriveMap } from "./drive-map";

/** Metres behind him and above the ground he is on. */
const BEHIND = 6;
const ABOVE = 3.1;
const NEAREST = 2;
/** What it looks at: metres ahead of him and above the ground. */
const LOOKS = { ahead: 3, above: 1.3 };
/** Where the line starts that has to be free. */
const HEAD = 1.9;
/** Metres between the looks along that line, and what stays free behind the camera. */
const LOOK_EVERY = 0.1;
const SPARE = 0.4;
/** Metres that the camera keeps above the ground. */
const OFF_GROUND = 0.4;
/** Vertical field of view in degrees, in usual and in upright windows. */
const VIEW = { usual: 50, upright: 62 };
const FSTOP = 5.6;
/** Per second: how fast it swings round behind him, follows him up and down, and goes back after coming closer. */
const SWING = 3;
const RISE = 6;
const BACK_OUT = 2;

export interface FollowCamera {
  advance(seconds: number, pose: RigPose): void;
  shot(aspect: number): Shot;
}

/** Starts right behind him. */
export function createFollowCamera(
  map: Pick<DriveMap, "groundAt" | "takenAt">,
  start: RigPose,
): FollowCamera {
  const at = start.position.clone();
  let round = start.heading;

  const isFree = ({ x, y, z }: Vector3) =>
    !map.takenAt(x, y, z) && y > map.groundAt(x, z).y + OFF_GROUND;
  const head = () => new Vector3(at.x, at.y + HEAD, at.z);
  const place = () =>
    new Vector3(
      at.x - Math.sin(round) * BEHIND,
      at.y + ABOVE,
      at.z - Math.cos(round) * BEHIND,
    );
  /** How much of the way from his head to its place it can go. */
  const freeShare = () => {
    const from = head();
    const to = place();
    const length = from.distanceTo(to);
    const spot = new Vector3();
    for (let way = LOOK_EVERY; way < length + SPARE; way += LOOK_EVERY)
      if (!isFree(spot.lerpVectors(from, to, way / length)))
        return Math.max(NEAREST, way - LOOK_EVERY - SPARE) / length;
    return 1;
  };
  let share = freeShare();

  return {
    advance(seconds, { position, heading, speed }) {
      at.x = position.x;
      at.z = position.z;
      at.y += (position.y - at.y) * eased(seconds, RISE);
      // Backing up it stays on its side of him.
      if (speed >= 0)
        round += shortTurn(heading - round) * eased(seconds, SWING);
      const free = freeShare();
      share =
        free < share ? free : share + (free - share) * eased(seconds, BACK_OUT);
    },
    shot(aspect) {
      const eye = head().lerp(place(), share);
      const target = new Vector3(
        at.x + Math.sin(round) * LOOKS.ahead,
        at.y + LOOKS.above,
        at.z + Math.cos(round) * LOOKS.ahead,
      );
      const view = MathUtils.lerp(
        VIEW.usual,
        VIEW.upright,
        uprightShare(aspect),
      );
      return {
        eye,
        target,
        focus: eye.distanceTo(head()),
        fstop: FSTOP,
        tall: Math.tan(MathUtils.degToRad(view / 2)),
      };
    },
  };
}

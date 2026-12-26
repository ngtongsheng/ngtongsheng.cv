/** Hands the rider to the visitor and back. Loaded only after the play button is pressed. */
import { MathUtils } from "three";
import layout from "../../../public/scene/land/layout.json";
import type { Shot } from "../camera";
import { eased, type RigPose } from "../characters/rider-rig";
import { type DriveKeys, listenForKeys } from "./drive-keys";
import { createDriveMap, type DriveMap } from "./drive-map";
import { createFollowCamera, type FollowCamera } from "./follow-camera";
import { type Footing, footingAt } from "./footing";
import { createRoadSand } from "./road-sand";
import { createScooter, type Scooter } from "./scooter";
import { withThumb } from "./steering";

const MAP = "/scene/land/drive-map.json";
/** Seconds for the camera from the orbit to the rider, and back. */
const FLIGHT = 1.4;
/** How quickly he settles from the lane's own height to the map's, and tilts with the ground, per second. */
const SETTLE = 5;
const TILT = 10;

export interface Play {
  /** Where the visitor has driven him; null while he rides his lap. */
  readonly pose: RigPose | null;
  /** Takes him over where he is. */
  enter(from: Readonly<RigPose>): void;
  leave(): void;
  advance(seconds: number): void;
  /** What the camera sees, given what it would see from the orbit. */
  shot(orbit: Shot, aspect: number): Shot;
}

/** From taking him over to leaving. */
interface Drive {
  scooter: Scooter;
  keys: DriveKeys;
  footing: Footing;
  /** How much higher than the map the lane had him. */
  above: number;
  pose: RigPose;
}

function mixed(a: Shot, b: Shot, share: number): Shot {
  return {
    eye: a.eye.clone().lerp(b.eye, share),
    target: a.target.clone().lerp(b.target, share),
    focus: MathUtils.lerp(a.focus, b.focus, share),
    fstop: MathUtils.lerp(a.fstop, b.fstop, share),
    tall: MathUtils.lerp(a.tall, b.tall, share),
  };
}

function createPlay(map: DriveMap, reducedMotion: boolean): Play {
  const ground = { ...map, sandAt: createRoadSand(layout.road) };
  let drive: Drive | null = null;
  /** Stays after leaving, for the way back. */
  let camera: FollowCamera | null = null;
  /** 0 on the orbit, 1 behind the rider. */
  let flown = 0;

  const leave = () => {
    drive?.keys.dispose();
    drive = null;
  };
  return {
    get pose() {
      return drive?.pose ?? null;
    },
    enter(from) {
      leave();
      const { position, heading, pitch, roll, speed } = from;
      const place = { x: position.x, z: position.z, heading };
      drive = {
        scooter: createScooter(ground, { ...place, speed, bend: 0 }),
        keys: listenForKeys(),
        footing: { y: position.y, pitch, roll },
        above: position.y - footingAt(map.groundAt, place).y,
        pose: { ...from, position: position.clone() },
      };
      camera = createFollowCamera(map, drive.pose);
    },
    leave,
    advance(seconds) {
      const step = reducedMotion ? 1 : seconds / FLIGHT;
      flown = MathUtils.clamp(flown + (drive ? step : -step), 0, 1);
      if (!drive) return;
      const { scooter, keys, footing, pose } = drive;
      scooter.advance(seconds, withThumb(keys.steering()));
      const { x, z, heading, speed, bend } = scooter.motion;
      const under = footingAt(map.groundAt, scooter.motion);
      drive.above *= 1 - eased(seconds, SETTLE);
      footing.y = under.y + drive.above;
      footing.pitch += (under.pitch - footing.pitch) * eased(seconds, TILT);
      footing.roll += (under.roll - footing.roll) * eased(seconds, TILT);
      pose.position.set(x, footing.y, z);
      const { pitch, roll } = footing;
      drive.pose = { ...pose, heading, pitch, roll, speed, bend };
      camera?.advance(seconds, drive.pose);
    },
    shot(orbit, aspect) {
      if (!camera || flown === 0) return orbit;
      const behind = camera.shot(aspect);
      return flown === 1
        ? behind
        : mixed(orbit, behind, MathUtils.smootherstep(flown, 0, 1));
    },
  };
}

/** Rejects when the map cannot be read. */
export async function loadPlay(
  reducedMotion: boolean,
  signal: AbortSignal,
): Promise<Play> {
  const response = await fetch(MAP, { signal });
  if (!response.ok) throw new Error(`${MAP} answered ${response.status}`);
  const line = layout.road.line.map(
    ([x = 0, y = 0, z = 0]) => [x, y, z] as const,
  );
  return createPlay(createDriveMap(await response.json(), line), reducedMotion);
}

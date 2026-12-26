/** The scooter's trip round the road loop: at full speed from the first frame and on without a stop. */
import { type Object3D, Vector3 } from "three";
import { z } from "zod";
import layout from "../../../public/scene/land/layout.json";
import {
  besidePath,
  type ClosedPath,
  closestDistance,
  createClosedPath,
  shortTurn,
} from "./closed-path";
import { createRiderRig, eased, type RiderRig } from "./rider-rig";

/** Metres per second. */
const SPEED = 6;
/** Times the speed while an answer streams. */
const RUSH = 1.8;
/** The sidecar hangs to the right, so the bike keeps this far left of the road's centre. */
export const LANE = 0.38;
/** Metres from the lane, and radians off its direction, within which he goes over to it softly, and how quickly, per second. */
const SOFT = { metres: 1, turn: 0.5, pace: 2.5 };

const point = z.tuple([z.number(), z.number(), z.number()]);
/** `line` is the centre of the road, once around, in the direction of travel. */
const layoutSchema = z.object({
  road: z.object({ line: z.array(point).min(4) }),
});
/** The street lamps beside the road: where each post stands and which way it is turned. */
const lampsSchema = z.object({
  lamps: z.array(z.object({ at: point, turn: z.number() })),
});

/** Where a post's lantern hangs: GLASS in art/props/lamp.py, in browser axes. */
const GLASS = new Vector3(-0.52, 2.72, 0);
const UP = new Vector3(0, 1, 0);

export function parseRoad(json: unknown): ClosedPath {
  return createClosedPath(layoutSchema.parse(json).road.line);
}

export function parseStreetLamps(json: unknown): Vector3[] {
  return lampsSchema.parse(json).lamps.map(({ at, turn }) =>
    GLASS.clone()
      .applyAxisAngle(UP, turn)
      .add(new Vector3(...at)),
  );
}

/** The road loop and the glasses of the lamps along it. */
export function islandRoad() {
  return { road: parseRoad(layout), streetLamps: parseStreetLamps(layout) };
}

export interface Ride {
  /** Metres once around the lane it drives. */
  lap: number;
  /** For anyone else who drives him. */
  rig: RiderRig;
  /** `rush` is how much of the extra speed of a streaming answer he takes; the engine always shakes with `energy`. */
  update(time: number, delta: number, energy: number, rush?: number): void;
  /** Goes on from the point of the lane that is nearest to where he was shown last, at the speed he had there. */
  rejoin(): void;
}

/** Puts the rider on the lane beside the place where the model has it. */
export function createRide(rider: Object3D, road: ClosedPath): Ride {
  const lane = besidePath(road, LANE);
  let distance = closestDistance(lane, rider.position);
  rider.position.copy(lane.at(distance).position);
  const rig = createRiderRig(rider);
  let speed = SPEED;
  /** What he was off the lane by when he came back to it, and how much of that is left. */
  let off = { position: new Vector3(), heading: 0, pitch: 0, roll: 0 };
  let left = 0;

  return {
    lap: lane.length,
    rig,
    update(time, delta, energy, rush = energy) {
      const pace = SPEED * (1 + rush * (RUSH - 1));
      speed += (pace - speed) * eased(delta, 1.4);
      distance += speed * delta;
      const { position, heading, slope, bend } = lane.at(distance);
      left *= 1 - eased(delta, SOFT.pace);
      rig.show(
        {
          position: position.addScaledVector(off.position, left),
          heading: heading + off.heading * left,
          pitch: Math.atan(slope) + off.pitch * left,
          roll: off.roll * left,
          speed,
          bend,
        },
        time,
        delta,
        energy,
      );
    },
    rejoin() {
      const { pose } = rig;
      distance = closestDistance(lane, pose.position);
      const { position, heading, slope } = lane.at(distance);
      const gap = pose.position.clone().sub(position);
      const turned = shortTurn(pose.heading - heading);
      if (gap.length() > SOFT.metres || Math.abs(turned) > SOFT.turn) {
        left = 0;
        speed = SPEED;
        return;
      }
      off = {
        position: gap,
        heading: turned,
        pitch: pose.pitch - Math.atan(slope),
        roll: pose.roll,
      };
      left = 1;
      speed = pose.speed;
    },
  };
}

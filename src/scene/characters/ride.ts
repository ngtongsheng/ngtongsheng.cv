/** The scooter's trip round the road loop: at full speed from the first frame and on without a stop. */
import { type Object3D, Vector3 } from "three";
import { z } from "zod";
import layout from "../../../public/scene/land/layout.json";
import {
  besidePath,
  type ClosedPath,
  closestDistance,
  createClosedPath,
} from "./closed-path";
import { createRiderRig, eased, type RiderRig } from "./rider-rig";

/** Metres per second. */
const SPEED = 6;
/** Times the speed while an answer streams. */
const RUSH = 1.8;
/** The sidecar hangs to the right, so the bike keeps this far left of the road's centre. */
const LANE = 0.38;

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
  update(time: number, delta: number, energy: number): void;
  /** Goes on from the point of the lane that is nearest to where he is now. */
  rejoin(): void;
}

/** Puts the rider on the lane beside the place where the model has it. */
export function createRide(rider: Object3D, road: ClosedPath): Ride {
  const lane = besidePath(road, LANE);
  let distance = closestDistance(lane, rider.position);
  rider.position.copy(lane.at(distance).position);
  const rig = createRiderRig(rider);
  let speed = SPEED;

  return {
    lap: lane.length,
    rig,
    update(time, delta, energy) {
      const pace = SPEED * (1 + energy * (RUSH - 1));
      speed += (pace - speed) * eased(delta, 1.4);
      distance += speed * delta;
      const { position, heading, slope, bend } = lane.at(distance);
      const pitch = Math.atan(slope);
      rig.show(
        { position, heading, pitch, roll: 0, speed, bend },
        time,
        delta,
        energy,
      );
    },
    rejoin() {
      distance = closestDistance(lane, rider.position);
      speed = SPEED;
    },
  };
}

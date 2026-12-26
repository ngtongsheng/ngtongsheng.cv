/** How the scooter stands on the ground: its height and its tilt, by what is under the three wheels. */
import type { DriveMap } from "./drive-map";
import type { ScooterPlace } from "./scooter";

/** Metres from his middle, as in art/characters/rider.py, times the rider's scale. */
const FRONT = 0.86;
const REAR = -0.65;
const SIDECAR = { left: -1.16, ahead: -0.12 };

export interface Footing {
  /** Height of the ground under his middle. */
  y: number;
  /** Radians, positive with the nose up. */
  pitch: number;
  /** Radians, positive with the sidecar down. */
  roll: number;
}

export function footingAt(
  groundAt: DriveMap["groundAt"],
  { x, z, heading }: ScooterPlace,
): Footing {
  const [east, south] = [Math.sin(heading), Math.cos(heading)];
  const height = (ahead: number, left: number) =>
    groundAt(x + east * ahead + south * left, z + south * ahead - east * left)
      .y;
  const rear = height(REAR, 0);
  const slope = (height(FRONT, 0) - rear) / (FRONT - REAR);
  const beside = rear + slope * (SIDECAR.ahead - REAR);
  const drop = beside - height(SIDECAR.ahead, SIDECAR.left);
  return {
    y: rear - slope * REAR,
    pitch: Math.atan(slope),
    roll: Math.atan(drop / -SIDECAR.left),
  };
}

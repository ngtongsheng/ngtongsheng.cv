/** The sheep graze: a step now and then round a small circle, head down, head up. */
import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { Patch } from "./blob-shadows";
import { BODY, type Body, type Visitor } from "./body";
import type { Flock } from "./flock";
import { createGaze } from "./gaze";
import { footStep, legFrame } from "./legs";
import type { Seat, SheepSpot } from "./load-characters";

/** Metres of the one stride a sheep of size 1 takes at a time, and how high its hooves go. */
export const SHEEP_STRIDE = 0.3;
const RAISE = 0.05;
/** Seconds one step lasts. */
const STEP = 1.8;
/** Where the neck turns with the nose in the grass, and how far the head tips there. */
const GRAZING = new Vector3(0, 0.33, 0.34);
const TIP = 0.75;

/** How far sheep `index` has walked, in its own metres, and how far its head is down, 0 to 1. */
export function grazeAt(time: number, index: number) {
  const period = 12 + ((index * 2.3) % 5);
  const since = time + index * 4.7;
  const round = Math.floor(since / period);
  const u = since - round * period;
  const down =
    MathUtils.smoothstep(u, STEP + 1.6, STEP + 2.8) *
    (1 - MathUtils.smoothstep(u, period - 1.3, period));
  return {
    distance: (round + MathUtils.smoothstep(u, 0, STEP)) * SHEEP_STRIDE,
    down,
  };
}

/** A step along a circle of radius `roam` through the seat; positive turns left. The seat's turn gives the heading there. */
export function roamingPlace(
  seat: Seat,
  roam: number,
  along: number,
  out: Vector3,
): { heading: number } {
  const heading = seat.turn + along / roam;
  out.set(
    seat.at[0] + (Math.cos(seat.turn) - Math.cos(heading)) * roam,
    seat.at[1],
    seat.at[2] + (Math.sin(heading) - Math.sin(seat.turn)) * roam,
  );
  return { heading };
}

const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);

/** Sheep whose seat the layout does not have yet are left out. */
export function createSheep(
  flock: Flock,
  places: (name: string) => Matrix4,
  spots: SheepSpot[],
  seats: ReadonlyMap<string, Seat>,
) {
  const hips = [0, 1, 2, 3].map((leg) =>
    new Vector3().setFromMatrixPosition(places(`sheep-hip-${leg}`)),
  );
  const neck = new Vector3().setFromMatrixPosition(places("sheep-neck"));
  const sheep = spots.flatMap((spot, index) => {
    const seat = seats.get(spot.seat);
    if (!seat) return [];
    return [
      {
        ...spot,
        seat: { ...seat, turn: seat.turn + (spot.turn ?? 0) },
        index,
        body: flock.copy("sheep-body"),
        head: flock.copy("sheep-head"),
        legs: hips.map(() => flock.copy("sheep-leg")),
        gaze: createGaze(),
      },
    ];
  });
  const patches: Patch[] = sheep.map(({ size }) => ({
    at: new Vector3(),
    size: [0.34 * size, 0.46 * size],
    turn: 0,
    strength: 0.85,
  }));

  /** Its circle's middle lies to its left, or to its right for a radius below 0. */
  const bodies: Body[] = sheep.map(({ seat, roam }) => ({
    x: seat.at[0],
    y: seat.at[1],
    z: seat.at[2],
    radius: BODY.sheep,
    keeps: {
      x: seat.at[0] + Math.cos(seat.turn) * roam,
      z: seat.at[2] - Math.sin(seat.turn) * roam,
      radius: Math.abs(roam) + BODY.sheep,
    },
  }));

  const root = new Matrix4();
  const part = new Matrix4();
  const move = new Matrix4();
  const turn = new Quaternion();
  const nod = new Quaternion();
  const position = new Vector3();
  const scale = new Vector3();
  const spot = new Vector3();
  const one = new Vector3(1, 1, 1);

  const update = (
    time: number,
    visitor: Visitor | null = null,
    seconds = 0,
  ) => {
    for (const [i, animal] of sheep.entries()) {
      const { seat, size, roam, start, index } = animal;
      const { distance, down: grazing } = grazeAt(time, index);
      const { heading } = roamingPlace(
        seat,
        roam,
        start + distance * size,
        position,
      );
      const { x, z } = position;
      const { share, yaw } = animal.gaze(seconds, x, z, heading, visitor);
      // With him about it lifts its head.
      const down = grazing * (1 - share);
      Object.assign(bodies[i] ?? {}, { x, z });
      turn.setFromAxisAngle(UP, heading);
      root.compose(position, turn, scale.setScalar(size));
      animal.body.put(root);

      for (const [leg, hip] of hips.entries()) {
        const { ahead, lift } = footStep(leg, distance, SHEEP_STRIDE, RAISE);
        spot.set(hip.x, lift, hip.z + ahead);
        animal.legs[leg]?.put(
          part.multiplyMatrices(root, legFrame(move, hip, spot, hip.y)),
        );
      }

      // Chewing with the head down, looking about with it up.
      const chew = Math.sin(time * 7 + index) * 0.05 * down;
      const about = Math.sin(time * 0.6 + index * 2) * 0.45;
      const look = MathUtils.lerp(about, yaw, share) * (1 - down);
      turn
        .setFromAxisAngle(UP, look)
        .multiply(nod.setFromAxisAngle(RIGHT, TIP * down + chew));
      spot.lerpVectors(neck, GRAZING, down);
      animal.head.put(
        part.multiplyMatrices(root, move.compose(spot, turn, one)),
      );

      const patch = patches[i];
      if (!patch) continue;
      patch.at.copy(position);
      patch.turn = heading;
    }
  };

  return { patches, bodies, update };
}

/** The cats that sit or lie at their places, and the head and tail every shared cat carries. */
import { Color, Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { Patch } from "./blob-shadows";
import { BODY, type Body, stillBody, type Visitor } from "./body";
import type { Copy, Flock } from "./flock";
import { createGaze } from "./gaze";
import type { CatSpot, Seat } from "./load-characters";

/** A head turns about a point this far under its middle. */
const NECK = 0.1;
const SIZE = 1.1;
/** A coat darker than this needs a gold ring to show its eyes, and pale lids. */
const DARK = 0.12;
const PALE_LID = "#f6d7b0";
const INK = "#33294a";
const UP = new Vector3(0, 1, 0);

const turned = new Euler(0, 0, 0, "YXZ");
const step = new Matrix4();

/** The head's frame: at its place on the body, turned about the neck. */
export function headFrame(
  out: Matrix4,
  body: Matrix4,
  place: Matrix4,
  yaw: number,
  pitch: number,
  roll: number,
): Matrix4 {
  return out
    .multiplyMatrices(body, place)
    .multiply(step.makeTranslation(0, -NECK, 0))
    .multiply(step.makeRotationFromEuler(turned.set(pitch, yaw, roll)))
    .multiply(step.makeTranslation(0, NECK, 0));
}

export function isDark(coat: string): boolean {
  const { r, g, b } = new Color(coat);
  return 0.21 * r + 0.72 * g + 0.07 * b < DARK;
}

export interface Head {
  /** `shut` closes the eyes: asleep, or in the middle of a blink. */
  put(frame: Matrix4, shut: boolean): void;
}

export function createHead(flock: Flock, coat: string): Head {
  const dark = isDark(coat);
  const skull = flock.copy("cat-head", coat);
  const eyes = flock.copy("cat-eyes");
  const iris = dark ? flock.copy("cat-iris") : null;
  const lids = flock.copy("cat-lids", dark ? PALE_LID : INK);
  return {
    put(frame, shut) {
      skull.put(frame);
      for (const open of [eyes, iris])
        if (shut) open?.hide();
        else open?.put(frame);
      if (shut) lids.put(frame);
      else lids.hide();
    },
  };
}

const at = new Vector3();
const where = new Matrix4();

/** A tail swung by `angle` about an axis through its root, at its place on the body. */
export function swungTail(
  out: Matrix4,
  body: Matrix4,
  place: Matrix4,
  axis: Vector3,
  angle: number,
): Matrix4 {
  at.setFromMatrixPosition(place);
  where.copy(place).setPosition(0, 0, 0);
  return out
    .copy(body)
    .multiply(step.makeTranslation(at))
    .multiply(step.makeRotationAxis(axis, angle))
    .multiply(where);
}

interface Perched {
  pose: CatSpot["pose"];
  base: Matrix4;
  look: number;
  /** Nose up by this much, for a cat that lies head-down on a slope. */
  chin: number;
  phase: number;
  body: Copy;
  head: Head;
  tail: Copy;
  at: readonly [number, number, number];
  turn: number;
  gaze: ReturnType<typeof createGaze>;
}

/** Where the cat rests: on its seat, turned with it, and laid along the slope under it. */
function restOf({ slope, size = SIZE }: CatSpot, seat: Seat, turn: number) {
  const position = new Vector3(...seat.at);
  const tilt = new Quaternion();
  if (slope) {
    // Across the way downhill: turning up about it tips up toward downhill.
    const across = new Vector3(Math.cos(slope.down), 0, -Math.sin(slope.down));
    tilt.setFromAxisAngle(across, slope.angle);
    position.addScaledVector(UP.clone().applyQuaternion(tilt), slope.lift);
  }
  tilt.multiply(new Quaternion().setFromAxisAngle(UP, turn));
  return new Matrix4().compose(position, tilt, new Vector3(size, size, size));
}

function patchOf({ pose, size = SIZE }: CatSpot, seat: Seat): Patch {
  const long = pose === "nap" ? 0.38 : 0.3;
  return {
    at: new Vector3(...seat.at),
    size: [0.25 * size, long * size],
    turn: seat.turn,
    strength: 0.9,
  };
}

/** Cats whose seat the layout does not have yet are left out. */
export function createSeatedCats(
  flock: Flock,
  places: (name: string) => Matrix4,
  spots: CatSpot[],
  seats: ReadonlyMap<string, Seat>,
) {
  const patches: Patch[] = [];
  const bodies: Body[] = [];
  const cats = spots.flatMap((spot, index) => {
    const seat = seats.get(spot.seat);
    if (!seat) return [];
    // A patch is flat, so on a slope there is none.
    if (!spot.slope) patches.push(patchOf(spot, seat));
    bodies.push(stillBody(seat.at, BODY.cat));
    const { slope } = spot;
    const turn = seat.turn + (spot.turn ?? 0);
    const cat: Perched = {
      pose: spot.pose,
      base: restOf(spot, seat, turn),
      look: spot.look ?? 0,
      chin: slope ? slope.angle * 0.5 * Math.cos(turn - slope.down) : 0,
      phase: index * 2.4,
      body: flock.copy(`cat-${spot.pose}`, spot.coat),
      head: createHead(flock, spot.coat),
      tail: flock.copy("cat-tail", spot.coat),
      at: seat.at,
      turn,
      gaze: createGaze(),
    };
    return [cat];
  });

  const body = new Matrix4();
  const head = new Matrix4();
  const tail = new Matrix4();
  const breathing = new Vector3();

  const update = (
    time: number,
    visitor: Visitor | null = null,
    seconds = 0,
  ) => {
    for (const [i, cat] of cats.entries()) {
      const { base, phase, chin } = cat;
      const asleep = cat.pose === "nap";
      const lungs = Math.sin(time * (asleep ? 1.5 : 2.2) + phase);
      const deep = asleep ? 1 : 0.2;
      breathing.set(
        1 + lungs * 0.012 * deep,
        1 + lungs * 0.03 * deep,
        1 + lungs * 0.012 * deep,
      );
      cat.body.put(body.copy(base).scale(breathing));
      // A tail flicks now and then.
      const flick =
        Math.max(0, Math.sin(time * 0.53 + phase * 1.3)) ** 8 *
        Math.sin(time * 8) *
        0.14;
      if (asleep) {
        const nod = lungs * 0.015 - chin;
        headFrame(head, base, places("nap-head"), cat.look, nod, 0);
        cat.head.put(head, true);
        swungTail(tail, base, places("nap-tail"), UP, 0.05 + flick);
      } else {
        const [x, , z] = cat.at;
        const { share, yaw } = cat.gaze(seconds, x, z, cat.turn, visitor);
        const look =
          Math.sin(time * 0.37 + phase) * Math.sin(time * 0.13 + phase * 1.7);
        headFrame(
          head,
          base,
          places("sit-head"),
          MathUtils.lerp(look * 0.6, yaw, share),
          Math.sin(time * 0.6 + phase) * 0.05 - chin,
          Math.sin(time * 0.23 + phase * 2) * 0.1,
        );
        const blinking = (time + phase) % (3.2 + ((i * 1.7) % 2.8)) < 0.13;
        cat.head.put(head, blinking);
        // Out from the body more than into it.
        const sway = 0.08 + Math.sin(time * 1.7 + phase) * 0.12 + flick;
        swungTail(tail, base, places("sit-tail"), UP, sway);
      }
      cat.tail.put(tail);
    }
  };

  return { patches, bodies, update };
}

/** The camera's way round the island: it turns by itself, and the visitor turns it and zooms. No events and no renderer here. */
import { MathUtils, Vector3 } from "three";
import layout from "../../public/scene/land/layout.json";
import { HALF_FRAME, heldAspect, type Shot, uprightShare } from "./camera";
import { lowestEye, lowestEyeSeeing } from "./clearance";

/** The middle of the rim. */
export const MIDDLE = { x: 8, z: 11 };
/** Radians per second, counter-clockwise from above: one turn in 126 s. */
const TURNING = 0.05;
/** One step of the zoom takes the camera this many times nearer. */
export const ZOOM_STEP = 1.28;
/** Steps from the whole island to the nearest place, about 12 m away. */
const STEPS = 9;
/** It starts one step in from the whole island. */
const START = 1 / STEPS;
/** Nearer than this share of the way it does not turn by itself. */
const HALF_WAY = 0.5;
/** Seconds without a gesture until it turns again, and how softly it stops and starts. */
const QUIET = 4;
const STOPPING = 0.2;
const STARTING = 1.5;
/** Seconds in which most of the way to where a gesture leads is done. */
const EASE = 0.15;
/** A longer gap between two frames, as after a hidden tab, counts as this many seconds. */
const LONGEST_FRAME = 0.1;
/** Share of the way from the middle to the rim that the target may go. */
const TO_RIM = 0.95;
/** The target may go to the rim once the camera is this many times nearer. */
const FREE_AT = 1.8;
/** Near things stand on their own ground: the target is lifted to it, fully within the first distance of a place. */
const ON_PLACE = { full: 3, none: 9 };
/** Over this many metres the camera goes softly from its own height to the lowest allowed one. */
const SOFT = 1;
/** Share of the way in from which the camera begins to rise over what stands close in front of it. */
const SEES_OVER = 0.4;
/** A pointer that moved less than this between two steps, in halves of the picture, still means the same place. */
const RESTS = 0.03;
/** Metres between the looks along a ray for what it hits. */
const LOOK_EVERY = 0.4;
/** No place on the island reaches higher than this. */
const HIGHEST = 16;

/** The camera at one end of the zoom, in metres and radians. `height` is where over the target it looks. */
interface Framing {
  distance: number;
  height: number;
  rise: number;
}

/**
 * Far, the whole rim and the windmill fit at every angle, above the chat with its first message: that is why the camera looks at a point
 * below the island. Near, it is flatter, so that a shop front fills the picture, and goes over whatever stands in its way.
 */
const USUAL = {
  far: { distance: 110, height: -6, rise: MathUtils.degToRad(30) },
  near: { distance: 12, height: 2, rise: MathUtils.degToRad(20) },
  lens: 41.5,
};
const UPRIGHT = {
  far: { distance: 115, height: -20, rise: MathUtils.degToRad(48) },
  near: { distance: 12, height: 2, rise: MathUtils.degToRad(28) },
  lens: 25.6,
};
/** Tangent of half the horizontal field of view that the rim needs in upright windows. */
const RIM_ACROSS = 0.33;
const FSTOP = { far: 8, near: 2 };

/** A point in the picture, both ways from -1 to 1 with `y` up, and the shape of the picture. */
export interface Spot {
  x: number;
  y: number;
  aspect: number;
}

/** A place on the ground. */
interface Place {
  x: number;
  z: number;
}

/** The end of the zoom that is reached, or null in between. A new orbit is in between. */
export type ZoomLimit = "in" | "out" | null;

export interface Orbit {
  /** Positive goes on counter-clockwise, as seen from above. */
  turnBy(radians: number): void;
  /** Positive goes nearer, toward what is seen at `toward` or else toward the present target. */
  zoomBy(steps: number, toward?: Spot): void;
  /** While held, as during a drag, it does not turn by itself. */
  hold(held: boolean): void;
  /** For coming back to it from elsewhere, unseen: as it was, but as at the start when it was close to a spot where no place is. */
  resume(): void;
  advance(seconds: number): void;
  shot(aspect: number): Shot;
}

/** Metres from the middle to the rim in the direction of a place. */
function rimToward({ x, z }: Place): number {
  const [east, south] = [x - MIDDLE.x, z - MIDDLE.z];
  const length = Math.hypot(east, south);
  if (length === 0) return Number.POSITIVE_INFINITY;
  const [dx, dz] = [east / length, south / length];
  let nearest = Number.POSITIVE_INFINITY;
  for (const [i, [ax = 0, , az = 0]] of layout.rim.entries()) {
    const [bx = 0, , bz = 0] = layout.rim[(i + 1) % layout.rim.length] ?? [];
    const [px, pz] = [ax - MIDDLE.x, az - MIDDLE.z];
    const [ex, ez] = [bx - ax, bz - az];
    const across = dx * ez - dz * ex;
    const away = (px * ez - pz * ex) / across;
    const along = (px * dz - pz * dx) / across;
    // A hair wide, so that nothing slips through where two edges meet.
    if (away > 0 && along > -1e-6 && along < 1 + 1e-6)
      nearest = Math.min(nearest, away);
  }
  return nearest;
}

/** The same place, or the last one on the way there that is within `reach`, a share of the way to the rim. */
function within(place: Place, reach: number): Place {
  const away = Math.hypot(place.x - MIDDLE.x, place.z - MIDDLE.z);
  if (away === 0) return place;
  return fromMiddle(place, Math.min(1, (reach * rimToward(place)) / away));
}

function fromMiddle({ x, z }: Place, times: number): Place {
  return {
    x: MIDDLE.x + (x - MIDDLE.x) * times,
    z: MIDDLE.z + (z - MIDDLE.z) * times,
  };
}

/** 0 with all of the island in sight, and the closer to 1 the nearer the camera is. */
function closeness(near: number): number {
  return 1 - ZOOM_STEP ** (-STEPS * near);
}

/** How far the target may be from the middle, as a share of the way to the rim. */
function reachAt(near: number): number {
  return TO_RIM * Math.min(1, closeness(near) / (1 - 1 / FREE_AT));
}

function framingAt(near: number, aspect: number): Framing {
  const upright = uprightShare(aspect);
  const at = ({ far, near: close }: typeof USUAL): Framing => {
    const distance = far.distance * (close.distance / far.distance) ** near;
    return {
      distance,
      height: MathUtils.mapLinear(
        distance,
        far.distance,
        close.distance,
        far.height,
        close.height,
      ),
      rise: MathUtils.lerp(far.rise, close.rise, near),
    };
  };
  const [a, b] = [at(USUAL), at(UPRIGHT)];
  return {
    distance: MathUtils.lerp(a.distance, b.distance, upright),
    height: MathUtils.lerp(a.height, b.height, upright),
    rise: MathUtils.lerp(a.rise, b.rise, upright),
  };
}

/** Which way the camera looks, and what is to the right and up in its picture. */
function sidesOf({ eye, target }: Shot) {
  const ahead = target.clone().sub(eye).normalize();
  const right = ahead
    .clone()
    .cross(new Vector3(0, 1, 0))
    .normalize();
  return { ahead, right, up: right.clone().cross(ahead) };
}

function rayThrough(shot: Shot, { x, y, aspect }: Spot): Vector3 {
  const { ahead, right, up } = sidesOf(shot);
  return ahead
    .addScaledVector(right, x * shot.tall * aspect)
    .addScaledVector(up, y * shot.tall);
}

/** Where a ray from the eye comes down to a height. Toward the sky that is far away, at that height. */
function downTo({ eye }: Shot, ray: Vector3, height: number): Vector3 {
  const way = (eye.y - height) / Math.max(-ray.y, 0.01);
  return ray.clone().multiplyScalar(way).add(eye).setY(height);
}

/** The places that one cannot see through or past: a gesture on them means them. */
const SOLID = [
  "cafe",
  "great-tree",
  "windmill",
  "observatory",
  "bookshop",
  "record-shop",
  "workshop",
  "cabin",
  "greenhouse",
  "vending-machine",
  "cassette",
] as const;

/** Whether a point is inside one of those places, taken as round and as high as it is. */
function isInPlace({ x, y, z }: Vector3): boolean {
  return SOLID.some((name) => {
    const {
      at: [east = 0, up = 0, south = 0],
      radius,
      height,
    } = layout.places[name];
    return y <= up + height && Math.hypot(x - east, z - south) <= radius;
  });
}

/**
 * What is seen at a spot of the picture: the place that stands there, or else the ground or the water. The clearance map
 * is no help here: in it a wire or a crown is a wall down to the ground.
 */
function seenAt(shot: Shot, spot: Spot): Vector3 {
  const ray = rayThrough(shot, spot);
  const ground = downTo(shot, ray, 0);
  if (ray.y > -0.01) return ground;
  const from = downTo(shot, ray, Math.min(HIGHEST, shot.eye.y));
  const looks = Math.ceil(from.distanceTo(ground) / LOOK_EVERY);
  const at = new Vector3();
  for (let look = 0; look < looks; look++) {
    at.lerpVectors(from, ground, look / looks);
    if (isInPlace(at)) return at;
  }
  return ground;
}

/** How high the ground is that the things around a place stand on. */
function groundNear({ x, z }: Place): number {
  let ground = 0;
  for (const { at } of Object.values(layout.places)) {
    const [east = 0, up = 0, south = 0] = at;
    const share =
      1 -
      MathUtils.smoothstep(
        Math.hypot(x - east, z - south),
        ON_PLACE.full,
        ON_PLACE.none,
      );
    ground = Math.max(ground, up * share);
  }
  return ground;
}

function isAtPlace({ x, z }: Place): boolean {
  return Object.values(layout.places).some(
    ({ at: [east = 0, , south = 0] }) => {
      return Math.hypot(x - east, z - south) < ON_PLACE.none;
    },
  );
}

/** The larger of two heights, without a kink where they pass each other. */
function softMax(a: number, b: number): number {
  const close = Math.max(0, SOFT - Math.abs(a - b));
  return Math.max(a, b) + (close * close) / (4 * SOFT);
}

function spotOf(shot: Shot, place: Vector3, aspect: number): Spot {
  const { ahead, right, up } = sidesOf(shot);
  const way = place.clone().sub(shot.eye);
  const tall = way.dot(ahead) * shot.tall;
  return { x: way.dot(right) / tall / aspect, y: way.dot(up) / tall, aspect };
}

/** Starts in the south, one step in from the whole island, turning. With `reducedMotion` only gestures move it, at once. */
export function createOrbit({
  reducedMotion,
  onZoomLimit,
}: {
  reducedMotion: boolean;
  onZoomLimit?: (limit: ZoomLimit) => void;
}): Orbit {
  // `level` is the height of the ground that the gestures went to, which the near camera stands on.
  const now = { angle: 0, near: START, level: 0, target: { ...MIDDLE } };
  const goal = { angle: 0, near: START, level: 0, target: { ...MIDDLE } };
  /** What the last steps nearer went to, and where the pointer was. */
  let grip: { spot: Spot; place: Vector3 } | null = null;
  let held = false;
  let quiet = QUIET;
  /** From 0, standing still, to 1, turning at full speed. */
  let turning = reducedMotion ? 0 : 1;

  const shotFrom = (
    { angle, near, level, target: at }: typeof now,
    aspect: number,
    clear = true,
  ): Shot => {
    const { distance, height, rise } = framingAt(near, aspect);
    const target = new Vector3(at.x, height + near * level, at.z);
    const upright = uprightShare(aspect);
    const eye = new Vector3()
      .setFromSphericalCoords(distance, Math.PI / 2 - rise, angle)
      .add(target);
    if (clear)
      eye.y = softMax(
        eye.y,
        MathUtils.lerp(
          lowestEye(eye.x, eye.z),
          lowestEyeSeeing(eye, target),
          MathUtils.smoothstep(near, SEES_OVER, 1),
        ),
      );
    return {
      eye,
      target,
      focus: eye.distanceTo(target),
      fstop: MathUtils.lerp(FSTOP.far, FSTOP.near, near),
      tall: MathUtils.lerp(
        HALF_FRAME / USUAL.lens / heldAspect(aspect),
        Math.max(HALF_FRAME / UPRIGHT.lens, RIM_ACROSS / aspect),
        upright,
      ),
    };
  };

  return {
    turnBy(radians) {
      grip = null;
      goal.angle += radians;
      quiet = 0;
    },
    zoomBy(steps, toward) {
      if (!toward || steps < 0 || quiet >= QUIET) grip = null;
      quiet = 0;
      const before = goal.near;
      const near = MathUtils.clamp(before + steps / STEPS, 0, 1);
      // Six sixths do not add up to exactly one, and the ends must be reached.
      goal.near =
        Math.abs(near - Math.round(near)) < 1e-9 ? Math.round(near) : near;
      onZoomLimit?.(goal.near === 1 ? "in" : goal.near === 0 ? "out" : null);
      if (goal.near < before) {
        // The way out leads back to the middle, wherever the pointer is.
        const left = closeness(goal.near) / closeness(before);
        goal.target = fromMiddle(goal.target, left);
        goal.level *= left;
      } else if (toward) {
        // What is seen there keeps its place in the picture while everything grows around it. That place is worked out
        // without the camera's lift over things: the lift hangs on where the target is, and would add up over the steps.
        const { aspect } = toward;
        // Where the camera is bound for, so that quick steps of the wheel hold on to the same thing.
        const from = { ...goal, near: before };
        // While the pointer rests, the steps go to one place, also when the camera's lift shows something else there.
        if (
          !grip ||
          Math.hypot(toward.x - grip.spot.x, toward.y - grip.spot.y) > RESTS
        ) {
          const hit = seenAt(shotFrom(from, aspect), toward);
          const { x, z } = within(hit, 1);
          grip = { spot: toward, place: new Vector3(x, hit.y, z) };
        }
        const { place } = grip;
        const spot = spotOf(shotFrom(from, aspect, false), place, aspect);
        goal.level = groundNear(place);
        const next = shotFrom(goal, aspect, false);
        const under = downTo(next, rayThrough(next, spot), place.y);
        goal.target = {
          x: goal.target.x + place.x - under.x,
          z: goal.target.z + place.z - under.z,
        };
      }
      goal.target = within(goal.target, reachAt(goal.near));
    },
    hold(next) {
      held = next;
      quiet = 0;
    },
    resume() {
      grip = null;
      held = false;
      quiet = 0;
      if (goal.near < HALF_WAY || isAtPlace(goal.target)) return;
      goal.near = START;
      goal.level = 0;
      goal.target = { ...MIDDLE };
      Object.assign(now, goal, { target: { ...MIDDLE } });
      onZoomLimit?.(null);
    },
    advance(seconds) {
      const delta = Math.min(seconds, LONGEST_FRAME);
      quiet = held ? 0 : quiet + delta;
      if (!reducedMotion) {
        const wanted = quiet >= QUIET && goal.near < HALF_WAY ? 1 : 0;
        const softness = wanted ? STARTING : STOPPING;
        turning += (wanted - turning) * (1 - Math.exp(-delta / softness));
        const turned = turning * TURNING * delta;
        now.angle += turned;
        goal.angle += turned;
      }
      const share = reducedMotion ? 1 : 1 - Math.exp(-delta / EASE);
      now.angle = MathUtils.lerp(now.angle, goal.angle, share);
      now.near = MathUtils.lerp(now.near, goal.near, share);
      now.level = MathUtils.lerp(now.level, goal.level, share);
      now.target = within(
        {
          x: MathUtils.lerp(now.target.x, goal.target.x, share),
          z: MathUtils.lerp(now.target.z, goal.target.z, share),
        },
        reachAt(now.near),
      );
    },
    shot: (aspect) => shotFrom(now, aspect),
  };
}

/** The camera's way round the island: it turns by itself, and the visitor turns it and zooms. No events and no renderer here. */
import { MathUtils, Vector3 } from "three";
import layout from "../../public/scene/land/layout.json";
import { HALF_FRAME, heldAspect, type Shot, uprightShare } from "./camera";

/** The middle of the rim. */
export const MIDDLE = { x: 8, z: 11 };
/** Radians per second, counter-clockwise from above: one turn in 126 s. */
const TURNING = 0.05;
/** One step of the zoom takes the camera this many times nearer. */
export const ZOOM_STEP = 1.26;
/** Steps from the whole island to the nearest place. */
const STEPS = 6;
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

/** The camera at one end of the zoom, in metres and radians. `height` is where on the middle axis it looks. */
interface Framing {
  distance: number;
  height: number;
  rise: number;
}

/**
 * Far, the whole rim and the windmill fit at every angle, above the chat with its first message: that is why the camera looks at a point
 * below the island. Near, it stays above the tree tops (13 m), whatever it stands over.
 */
const USUAL = {
  far: { distance: 110, height: -6, rise: MathUtils.degToRad(30) },
  near: { distance: 24, height: 3, rise: MathUtils.degToRad(31) },
  lens: 41.5,
};
const UPRIGHT = {
  far: { distance: 115, height: -20, rise: MathUtils.degToRad(48) },
  near: { distance: 24, height: 3, rise: MathUtils.degToRad(40) },
  lens: 25.6,
};
/** Tangent of half the horizontal field of view that the rim needs in upright windows. */
const RIM_ACROSS = 0.33;
const FSTOP = { far: 8, near: 2.8 };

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

/** The end of the zoom that is reached, or null in between. A new orbit is at "out". */
export type ZoomLimit = "in" | "out" | null;

export interface Orbit {
  /** Positive goes on counter-clockwise, as seen from above. */
  turnBy(radians: number): void;
  /** Positive goes nearer, toward what is seen at `toward` or else toward the present target. */
  zoomBy(steps: number, toward?: Spot): void;
  /** While held, as during a drag, it does not turn by itself. */
  hold(held: boolean): void;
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

/** Where the ground is at a spot of the picture. Toward the sky that is far away. */
function groundAt(shot: Shot, { x, y, aspect }: Spot): Place {
  const { ahead, right, up } = sidesOf(shot);
  const ray = ahead
    .addScaledVector(right, x * shot.tall * aspect)
    .addScaledVector(up, y * shot.tall);
  const metres = shot.eye.y / Math.max(-ray.y, 0.01);
  return { x: shot.eye.x + ray.x * metres, z: shot.eye.z + ray.z * metres };
}

function spotOf(shot: Shot, place: Place, aspect: number): Spot {
  const { ahead, right, up } = sidesOf(shot);
  const way = new Vector3(place.x, 0, place.z).sub(shot.eye);
  const tall = way.dot(ahead) * shot.tall;
  return { x: way.dot(right) / tall / aspect, y: way.dot(up) / tall, aspect };
}

/** Starts in the south with the whole island in sight, turning. With `reducedMotion` only gestures move it, at once. */
export function createOrbit({
  reducedMotion,
  onZoomLimit,
}: {
  reducedMotion: boolean;
  onZoomLimit?: (limit: ZoomLimit) => void;
}): Orbit {
  const now = { angle: 0, near: 0, target: { ...MIDDLE } };
  const goal = { angle: 0, near: 0, target: { ...MIDDLE } };
  let held = false;
  let quiet = QUIET;
  /** From 0, standing still, to 1, turning at full speed. */
  let turning = reducedMotion ? 0 : 1;

  const shotFrom = (
    { angle, near, target: at }: typeof now,
    aspect: number,
  ): Shot => {
    const { distance, height, rise } = framingAt(near, aspect);
    const target = new Vector3(at.x, height, at.z);
    const upright = uprightShare(aspect);
    return {
      eye: new Vector3()
        .setFromSphericalCoords(distance, Math.PI / 2 - rise, angle)
        .add(target),
      target,
      focus: distance,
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
      goal.angle += radians;
      quiet = 0;
    },
    zoomBy(steps, toward) {
      quiet = 0;
      const before = goal.near;
      const near = MathUtils.clamp(before + steps / STEPS, 0, 1);
      // Six sixths do not add up to exactly one, and the ends must be reached.
      goal.near =
        Math.abs(near - Math.round(near)) < 1e-9 ? Math.round(near) : near;
      onZoomLimit?.(goal.near === 1 ? "in" : goal.near === 0 ? "out" : null);
      if (goal.near < before) {
        // The way out leads back to the middle, wherever the pointer is.
        goal.target = fromMiddle(
          goal.target,
          closeness(goal.near) / closeness(before),
        );
      } else if (toward) {
        // What is seen there keeps its place in the picture while everything grows around it.
        const { aspect } = toward;
        const seen = shotFrom(now, aspect);
        const place = within(groundAt(seen, toward), 1);
        const under = groundAt(
          shotFrom(goal, aspect),
          spotOf(seen, place, aspect),
        );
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

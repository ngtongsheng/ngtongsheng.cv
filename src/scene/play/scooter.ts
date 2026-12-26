/** How the scooter drives, seen from above: a bicycle that turns about its rear wheel and slides along what is closed. */
import { MathUtils } from "three";
import type { Body } from "../characters/body";
import { shortTurn } from "../characters/closed-path";
import type { DriveMap } from "./drive-map";
import type { Steering } from "./steering";

/** Metres per second. */
const TOP = { sand: 7, grass: 4.5, reverse: 1.5 };
/** Metres per second gained or lost in a second. `soften` rounds off the last bit up to the speed that is wanted. */
const PULL = { ahead: 4.2, reverse: 3, brake: 8.5, roll: 2.4, soften: 4 };
/** Metres: the tightest turn, and how much wider it gets per (metre per second) squared. */
const TURN = { tightest: 2, wider: 0.15 };
/** Share of the speed that he gives up in the tightest turn. */
const SLOWER_IN_BENDS = 0.3;
/** How quickly the bars follow, per second. */
const BARS = 7;
/** Radians per metre that a wall turns him along itself, and the angle to it from which it just stops him. */
const ALONG_WALL = 1.2;
const HEAD_ON = MathUtils.degToRad(88);
/**
 * Wedged in, he does not get this many metres in so many seconds. Then he turns on the spot, in radians per second, one way
 * and the other for `each` seconds.
 */
const WEDGED = { metres: 0.5, after: 0.9, swing: 1.5, each: 1.5 };
/** The longest step in seconds. At full speed that is 6 cm, less than anything closed is wide. */
const STEP = 1 / 120;
/** Metres from his middle back to the rear wheel. */
const REAR = 0.65;
/** What must stay in the open: metres to his left and ahead of his middle, and the radius. */
export const OUTLINE = [
  { left: 0, ahead: 0.85, radius: 0.4 },
  { left: 0, ahead: -0.75, radius: 0.4 },
  { left: -0.75, ahead: -0.05, radius: 0.5 },
] as const;
/** Pushes out of a corner before giving up, and how deep in metres still counts as out. */
const PUSHES = 6;
const CLOSE = 0.005;
/** Bodies farther than this from his middle cannot touch him within a step. */
const NEARBY = 3;

export interface ScooterPlace {
  x: number;
  z: number;
  /** Spin around the up axis; 0 looks along +Z. */
  heading: number;
}

export interface ScooterMotion extends ScooterPlace {
  /** Metres per second, negative in reverse. */
  speed: number;
  /** Radians of turning per metre, positive to the left. */
  bend: number;
}

export interface Scooter {
  readonly motion: Readonly<ScooterMotion>;
  /** `bodies` are people and animals where they are now. He keeps out of them as out of a wall. */
  advance(seconds: number, steering: Steering, bodies?: readonly Body[]): void;
}

export interface ScooterGround {
  roomAt: DriveMap["roomAt"];
  /** Which way leads back to where there is room for sure, if there is one. */
  wayToRoad: DriveMap["wayToRoad"];
  /** 1 on sand, 0 on grass. */
  sandAt(x: number, z: number): number;
}

/** Where the circles of the outline are when he stands at a place. */
export function outlineAt({ x, z, heading }: ScooterPlace) {
  const [east, south] = [Math.sin(heading), Math.cos(heading)];
  return OUTLINE.map(({ left, ahead, radius }) => ({
    x: x + east * ahead + south * left,
    z: z + south * ahead - east * left,
    radius,
  }));
}

function nextSpeed(speed: number, wanted: Steering, sand: number, dt: number) {
  const { ahead, turn } = wanted;
  const toward = (goal: number, most: number) => {
    const gap = goal - speed;
    const step = Math.min(
      most * dt,
      Math.abs(gap) * (1 - Math.exp(-PULL.soften * dt)),
    );
    return speed + Math.sign(gap) * step;
  };
  const lose = (rate: number) =>
    Math.sign(speed) * Math.max(0, Math.abs(speed) - rate * dt);
  if (ahead * speed < 0) return lose(PULL.brake * Math.abs(ahead));
  if (ahead < 0) return toward(ahead * TOP.reverse, PULL.reverse);
  const top =
    MathUtils.lerp(TOP.grass, TOP.sand, sand) *
    (1 - SLOWER_IN_BENDS * Math.abs(turn)) *
    ahead;
  if (speed <= top && ahead > 0) return toward(top, PULL.ahead);
  return Math.sign(speed) * Math.max(top, Math.abs(lose(PULL.roll)));
}

export function createScooter(
  ground: ScooterGround,
  start: ScooterMotion,
): Scooter {
  let motion = { ...start };
  /** From -1 to 1, like the turn that is wanted. */
  let bars = 0;
  /** Where he was when he last got anywhere, and for how many seconds he should have been going since. */
  let wedged = { x: start.x, z: start.z, seconds: 0 };

  /**
   * The bodies close by, each with the room it takes in this step: its own, but never more than what is between it and
   * him already. So one that walks up to him cannot hold him fast, and he can never get nearer than he is.
   */
  let around: Body[] = [];
  const meet = (bodies: readonly Body[], place: ScooterPlace) => {
    const circles = outlineAt(place);
    around = bodies
      .filter(({ x, z }) => Math.hypot(x - place.x, z - place.z) < NEARBY)
      .map((body) => ({
        ...body,
        radius: Math.min(
          body.radius,
          ...circles.map(
            ({ x, z, radius }) => Math.hypot(x - body.x, z - body.z) - radius,
          ),
        ),
      }));
  };

  /** Metres that the circle that is worst off lacks, and the way out for it. */
  const squeeze = (place: ScooterPlace) => {
    let worst = { lacks: Number.NEGATIVE_INFINITY, out: { x: 0, z: 0 } };
    for (const { x, z, radius } of outlineAt(place)) {
      const { metres, out } = ground.roomAt(x, z);
      if (radius - metres > worst.lacks)
        worst = { lacks: radius - metres, out };
      for (const body of around) {
        const away = Math.hypot(x - body.x, z - body.z);
        const lacks = radius + body.radius - away;
        if (lacks > worst.lacks && away > 0)
          worst = {
            lacks,
            out: { x: (x - body.x) / away, z: (z - body.z) / away },
          };
      }
    }
    return worst;
  };
  /** Moves a place into the open. `from` is the direction it was pushed in, null without a push. */
  const pushOut = (place: ScooterPlace) => {
    let { x, z } = place;
    const { heading } = place;
    let [east, south] = [0, 0];
    for (let push = 0; push < PUSHES; push++) {
      const { lacks, out } = squeeze({ x, z, heading });
      if (lacks <= 0) break;
      x += out.x * lacks;
      z += out.z * lacks;
      east += out.x * lacks;
      south += out.z * lacks;
    }
    const pushed = Math.hypot(east, south);
    return {
      place: { x, z, heading },
      from: pushed > 0 ? { x: east / pushed, z: south / pushed } : null,
      open: squeeze({ x, z, heading }).lacks <= CLOSE,
    };
  };

  const step = (dt: number, wanted: Steering, bodies: readonly Body[]) => {
    const { x, z, heading } = motion;
    meet(bodies, motion);
    let speed = nextSpeed(motion.speed, wanted, ground.sandAt(x, z), dt);
    bars += (wanted.turn - bars) * (1 - Math.exp(-BARS * dt));
    const bend = bars / (TURN.tightest + TURN.wider * speed ** 2);

    const turned = speed * dt * bend;
    const way = heading + turned / 2;
    const next = heading + turned;
    let to = pushOut({
      x:
        x +
        REAR * (Math.sin(next) - Math.sin(heading)) +
        Math.sin(way) * speed * dt,
      z:
        z +
        REAR * (Math.cos(next) - Math.cos(heading)) +
        Math.cos(way) * speed * dt,
      heading: next,
    });
    if (to.from) {
      // The wall turns him along itself. By the time he is in line, what is left of the speed is its part along the wall.
      const sign = Math.sign(speed);
      const [east, south] = [Math.sin(next) * sign, Math.cos(next) * sign];
      const into = -(east * to.from.x + south * to.from.z);
      if (into > 0) {
        const angle = Math.asin(Math.min(1, into));
        if (angle > HEAD_ON) speed = 0;
        const swing = Math.min(angle, ALONG_WALL * Math.abs(speed) * dt);
        speed *= Math.cos(angle) / Math.cos(angle - swing);
        const side = Math.sign(south * to.from.x - east * to.from.z);
        const swung = pushOut({ ...to.place, heading: next + side * swing });
        if (swung.open) to = swung;
      }
    }
    motion = to.open
      ? { ...to.place, speed, bend }
      : { x, z, heading, speed: 0, bend };

    const gone = Math.hypot(motion.x - wedged.x, motion.z - wedged.z);
    if (!wanted.ahead || gone > WEDGED.metres)
      wedged = { x: motion.x, z: motion.z, seconds: 0 };
    else wedged.seconds += dt;
    if (wedged.seconds > WEDGED.after) turnFree(dt, wanted);
  };
  /** Turns the end that is to go first toward the way out, or away from it when that has not helped. */
  const turnFree = (dt: number, { ahead }: Steering) => {
    const { x, z, heading } = motion;
    const way = ground.wayToRoad(x, z);
    if (!way) return;
    const goal = Math.atan2(way.x * ahead, way.z * ahead);
    const most = WEDGED.swing * dt;
    const tries = Math.floor((wedged.seconds - WEDGED.after) / WEDGED.each);
    const swing =
      MathUtils.clamp(shortTurn(goal - heading), -most, most) *
      (tries % 2 ? -1 : 1);
    const { open, place } = pushOut({ x, z, heading: heading + swing });
    if (open) motion = { ...motion, ...place };
  };

  return {
    get motion() {
      return motion;
    },
    advance(seconds, steering, bodies = []) {
      const steps = Math.ceil(seconds / STEP - 1e-9);
      for (let done = 0; done < steps; done++)
        step(seconds / steps, steering, bodies);
    },
  };
}

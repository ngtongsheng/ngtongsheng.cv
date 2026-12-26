/** Drives the rider back to his lane, with the same bars and the same wheels as the visitor. */
import { MathUtils } from "three";
import { type ClosedPath, shortTurn } from "../characters/closed-path";
import type { DriveMap } from "./drive-map";
import type { ScooterMotion } from "./scooter";
import type { Steering } from "./steering";

/** Share of full speed: what he rides his lap with. */
const AHEAD = 6 / 7;
/** In turns toward something behind him he slows down to this share. */
const SLOWEST = 0.55;
/** He steers for a point this many metres on, more when he is fast. */
const LOOKS = { ahead: 1.6, perSpeed: 0.25, step: 0.2 };
/**
 * What is behind him, inside his tightest circle, he turns to backwards: from so many radians on, until so few. Also when
 * something has `held` him back for so many seconds, which is below so many metres per second. Never for longer than `most`
 * seconds, and then he goes ahead for `rest` seconds first.
 */
const BACKING = {
  from: 1.5,
  until: 0.6,
  least: 0.7,
  most: 2.5,
  held: 0.8,
  free: 0.1,
  freeAhead: 1.3,
  rest: 1.5,
};
const CIRCLE = 2.6;
/** Closer to the lane than this he turns into it. The road is open all the way across. */
const BESIDE = 1.3;
/** On the lane: metres beside it, radians off its direction. */
const JOINED = { metres: 0.5, turn: 0.3, speed: 1 };
/** Metres between the points of the lane that are looked at. */
const EVERY = 0.25;
/**
 * Within so many seconds he gets so many metres away or turns so many radians, or he makes no way. Out of a tight corner he
 * goes back and forth, so while he moves at all he has longer. Nor does he make way when all takes too long.
 */
const WAY = {
  seconds: 3,
  shuffling: 6,
  moves: 0.1,
  metres: 0.6,
  turn: 0.6,
  most: 60,
};

export interface WayHome {
  readonly state: "driving" | "joined" | "stuck";
  steer(seconds: number, motion: Readonly<ScooterMotion>): Steering;
}

export function createWayHome(
  map: Pick<DriveMap, "wayToRoad">,
  lane: ClosedPath,
): WayHome {
  const points = Array.from(
    { length: Math.ceil(lane.length / EVERY) },
    (_, i) => {
      const { position, heading } = lane.at(i * EVERY);
      return { x: position.x, z: position.z, heading };
    },
  );
  const nearest = (x: number, z: number) => {
    let best = { along: 0, metres: Number.POSITIVE_INFINITY, heading: 0 };
    for (const [i, point] of points.entries()) {
      const metres = Math.hypot(point.x - x, point.z - z);
      if (metres < best.metres)
        best = { along: i * EVERY, metres, heading: point.heading };
    }
    return best;
  };
  /** Where the way leads within so many metres, and how many of them are left at the lane. */
  const follow = (x: number, z: number, metres: number) => {
    let left = metres;
    while (left > 0 && nearest(x, z).metres > BESIDE) {
      const way = map.wayToRoad(x, z);
      if (!way) break;
      const step = Math.min(LOOKS.step, left);
      x += way.x * step;
      z += way.z * step;
      left -= step;
    }
    return { x, z, left };
  };

  let state: WayHome["state"] = "driving";
  let seconds = 0;
  /** Where he last got to, and when. */
  let last = { x: Number.POSITIVE_INFINITY, z: 0, heading: 0, seconds: 0 };
  /** Whether he has moved at all since then. */
  let moves = false;
  /** Seconds that he has been backing, below 0 while he may not, and how long something has held him back. */
  let backing = 0;
  let held = 0;

  const isBacking = (
    passed: number,
    off: number,
    away: number,
    speed: number,
  ) => {
    const free = backing > 0 ? BACKING.free : BACKING.freeAhead;
    held = Math.abs(speed) < free ? held + passed : 0;
    if (backing <= 0) {
      const inCircle = away < 2 * CIRCLE * Math.sin(Math.min(off, Math.PI / 2));
      backing = Math.min(0, backing + passed);
      const turns = off > BACKING.from && inCircle;
      const pinned = held > BACKING.held && off > BACKING.until / 2;
      if (backing < 0 || !(turns || pinned)) return false;
      held = 0;
    }
    backing += passed;
    if (backing > BACKING.least && off < BACKING.until) backing = 0;
    else if (backing > BACKING.most || held > BACKING.held)
      backing = -BACKING.rest;
    if (backing <= 0) held = 0;
    return backing > 0;
  };
  const makesWay = ({ x, z, heading }: ScooterMotion) => {
    const gone = Math.hypot(x - last.x, z - last.z);
    const turned = Math.abs(shortTurn(heading - last.heading));
    if (gone > WAY.metres || turned > WAY.turn) {
      last = { x, z, heading, seconds };
      moves = false;
    } else if (gone > WAY.moves || turned > WAY.moves) moves = true;
    const patience = moves ? WAY.shuffling : WAY.seconds;
    return seconds - last.seconds < patience && seconds < WAY.most;
  };

  return {
    get state() {
      return state;
    },
    steer(passed, motion) {
      const { x, z, heading, speed } = motion;
      const far = LOOKS.ahead + LOOKS.perSpeed * Math.abs(speed);
      const end = follow(x, z, far);
      let goal: { x: number; z: number } = end;
      if (end.left > 0) {
        const { position } = lane.at(nearest(end.x, end.z).along + end.left);
        goal = position;
      }
      const away = Math.hypot(goal.x - x, goal.z - z);
      const off = shortTurn(Math.atan2(goal.x - x, goal.z - z) - heading);
      seconds += passed;
      const beside = nearest(x, z);
      if (
        beside.metres < JOINED.metres &&
        speed > JOINED.speed &&
        Math.abs(shortTurn(beside.heading - heading)) < JOINED.turn
      )
        state = "joined";
      else state = makesWay(motion) ? "driving" : "stuck";
      if (isBacking(passed, Math.abs(off), away, speed))
        return { ahead: -1, turn: -Math.sign(off) };
      // The circle through the goal that he is on already, as bars: the turn of the scooter gets wider with speed.
      const bend =
        Math.abs(off) > Math.PI / 2
          ? Math.sign(off)
          : (2 * Math.sin(off)) / Math.max(away, 0.5);
      const turn = MathUtils.clamp(bend * (2 + 0.15 * speed ** 2), -1, 1);
      const slower = MathUtils.smoothstep(Math.abs(off), 0.3, 1.5);
      return { ahead: MathUtils.lerp(AHEAD, SLOWEST, slower), turn };
    },
  };
}

/** The camera behind the rider. It never enters anything: with something in its way it comes closer, and then rises. */
import { MathUtils, Vector3 } from "three";
import { type Shot, uprightShare } from "../camera";
import { shortTurn } from "../characters/closed-path";
import { eased, type RigPose } from "../characters/rider-rig";
import { thingHeight } from "../clearance";
import type { DriveMap } from "./drive-map";
import type { Look } from "./look-around";

/** Metres above the ground where the line to the camera starts, over his head. The camera moves on a ball around it. */
const HEAD = 1.9;
/** 3.4 m above the ground at 7.5 m: any lower, and he hides the road ahead. */
const RISE = Math.asin(1.5 / 7.5);
const NEAREST = 2;
/** What it looks at: metres beyond him and above the ground. Close to him or steeply from above it looks at himself. */
const LOOKS = { ahead: 3, above: 1.3, from: 6, steep: MathUtils.degToRad(55) };
/** Metres between the looks along the line. */
const LOOK_EVERY = 0.125;
/** What stays free around the camera, and how far it keeps above the ground. */
const SPARE = 0.3;
const HAIR = 0.02;
const OFF_GROUND = 0.45;
/** Up to here the map knows what is taken. A roof goes on above that up to its top, a crown that only starts there is open. */
const MAP_REACHES = 4.19;
/** It rises when it cannot get this far from him, by steps, up to the last one. */
const TOO_CLOSE = 2.6;
const LIFTS = [0, 12, 24, 36, 48, 60, 70].map(MathUtils.degToRad);
/** Out of what it got into: metres between the looks, and how far it goes toward him for it and any other way. */
const OUT = { step: 0.05, nearer: 0.35, most: 4 };
/** Shares of the way that lead toward him, up and aside. */
type WayOut = readonly [near: number, up: number, side: number];
const NEARER: WayOut = [1, 0, 0];
const WAYS_OUT: readonly WayOut[] = [
  [0, 1, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, 0.7, 0.7],
  [0, 0.7, -0.7],
  [0.7, 0.7, 0],
  [0.7, 0, 0.7],
  [0.7, 0, -0.7],
  [-1, 0, 0],
];
const SINKS_BY = MathUtils.degToRad(12);
const HIGHEST = MathUtils.degToRad(80);
/** Something narrower than he is may cross the line for so many seconds. */
const THIN = { metres: 0.9, deep: 0.6, seconds: 0.25 };
/** Seconds that it looks ahead for what will be in its way. */
const FORESEEN = [0.1, 0.2, 0.3, 0.45];
/** Vertical field of view in degrees, in usual and in upright windows. */
const VIEW = { usual: 50, upright: 62 };
const FSTOP = 5.6;
/** Per second: how fast it swings round behind him, follows him up and down, comes closer and goes back, rises and sinks. */
const PACE = { swing: 4, height: 6, closer: 20, back: 2, rise: 8, sink: 1.5 };
/** At most, in radians and metres per second. */
const MOST = { swing: 3, rise: 2.5, closer: 22, turn: 3.6 };
/** Metres in one frame that he cannot have driven: he was put there. */
const PUT = 2;

export interface FollowCamera {
  advance(seconds: number, pose: Readonly<RigPose>, look: Look): void;
  shot(aspect: number): Shot;
}

/** Starts right behind him. */
export function createFollowCamera(
  map: Pick<DriveMap, "groundAt" | "takenAt">,
  start: Readonly<RigPose>,
  look: Look,
): FollowCamera {
  const at = start.position.clone();
  /** Which way it looks at him when nobody looks around. */
  let round = start.heading;
  let seen = { round: look.round, up: look.up };
  /** Radians that it has risen because something is in its way. */
  let lift = 0;
  let length = look.distance;
  /** For how long something thin has been in the way. */
  let crossed = 0;
  /** From the camera to what it looks at. */
  let facing = new Vector3();

  const isFree = (x: number, y: number, z: number) => {
    const ground = map.groundAt(x, z).y;
    if (y < ground + OFF_GROUND) return false;
    const top = ground + MAP_REACHES;
    return !(
      map.takenAt(x, Math.min(y, top), z) &&
      (y < top || y < thingHeight(x, z))
    );
  };
  const hasRoom = ({ x, y, z }: Vector3) =>
    isFree(x, y, z) &&
    isFree(x + SPARE, y, z) &&
    isFree(x - SPARE, y, z) &&
    isFree(x, y, z + SPARE) &&
    isFree(x, y, z - SPARE) &&
    isFree(x, y + SPARE, z);
  /** Not on the very edge either. */
  const isOutside = ({ x, y, z }: Vector3) =>
    [-HAIR, HAIR].every(
      (off) =>
        isFree(x + off, y + HAIR, z + off) &&
        isFree(x + off, y - HAIR, z + off) &&
        isFree(x + off, y + HAIR, z - off) &&
        isFree(x + off, y - HAIR, z - off),
    );
  /** From his head to the camera. */
  const direction = (angle: number, lifted: number) =>
    new Vector3().setFromSphericalCoords(
      1,
      Math.PI / 2 - Math.min(HIGHEST, RISE + seen.up + lifted),
      angle + seen.round + Math.PI,
    );
  const isThin = ({ x, y, z }: Vector3, way: Vector3) => {
    const flat = Math.hypot(way.x, way.z);
    const [east, south] = [way.z / flat, -way.x / flat];
    let metres = LOOK_EVERY;
    for (const side of [1, -1])
      for (
        let aside = LOOK_EVERY;
        metres < THIN.metres &&
        !isFree(x + east * aside * side, y, z + south * aside * side);
        aside += LOOK_EVERY
      )
        metres += LOOK_EVERY;
    return metres < THIN.metres;
  };
  /** How far from the head it can be, up to `most` metres, and whether that is past something thin. */
  const reach = (
    from: Vector3,
    way: Vector3,
    most: number,
    pastThin: boolean,
  ) => {
    const spot = new Vector3();
    const looks = Math.ceil(most / LOOK_EVERY);
    const lookAt = (look: number) =>
      spot.copy(from).addScaledVector(way, (look / looks) * most);
    let past = false;
    let deep = 0;
    let end = 1;
    for (; end <= looks; end++) {
      const { x, y, z } = lookAt(end);
      if (isFree(x, y, z)) {
        deep = 0;
        continue;
      }
      deep += LOOK_EVERY;
      if (!pastThin || deep > THIN.deep || !isThin(spot, way)) break;
      past = true;
    }
    end--;
    while (end > 0 && !hasRoom(lookAt(end))) end--;
    const metres = (end / looks) * most;
    return { metres, past };
  };
  const head = () => new Vector3(at.x, at.y + HEAD, at.z);
  /** The least that it has to rise to get away from him, or else what gets it farthest. */
  const neededLift = (
    from: Vector3,
    angle: number,
    most: number,
    pastThin: boolean,
  ) => {
    let best = { lift: 0, metres: 0 };
    for (const lifted of LIFTS) {
      const { metres } = reach(from, direction(angle, lifted), most, pastThin);
      if (metres >= Math.min(most, TOO_CLOSE)) return lifted;
      if (metres > best.metres + LOOK_EVERY) best = { lift: lifted, metres };
    }
    return best.lift;
  };
  const swing = (angle: number, heading: number, seconds: number) => {
    const most = MOST.swing * seconds;
    const wanted = shortTurn(heading - angle) * eased(seconds, PACE.swing);
    return angle + MathUtils.clamp(wanted, -most, most);
  };
  /**
   * Whatever it is on its way to, it is not inside anything meanwhile: a little nearer to him if that helps, or else the
   * shortest way out, but not nearer than it may be.
   */
  const stayOut = (from: Vector3) => {
    const way = direction(round, lift);
    const eye = from.clone().addScaledVector(way, length);
    if (isOutside(eye)) return;
    const aside = new Vector3(way.z, 0, -way.x).normalize();
    const above = way.clone().cross(aside);
    const spot = new Vector3();
    const isWayOut = (metres: number, [near, up, side]: WayOut) => {
      spot
        .copy(eye)
        .addScaledVector(way, -near * metres)
        .addScaledVector(above, up * metres)
        .addScaledVector(aside, side * metres);
      const away = spot.distanceTo(from);
      const rise = Math.asin((spot.y - from.y) / away);
      if (away < NEAREST || rise > HIGHEST || !isOutside(spot)) return false;
      length = away;
      const flat = Math.atan2(from.x - spot.x, from.z - spot.z);
      round += shortTurn(flat - round - seen.round);
      lift = rise - RISE - seen.up;
      return true;
    };
    for (let metres = OUT.step; metres <= OUT.nearer; metres += OUT.step)
      if (isWayOut(metres, NEARER)) return;
    for (let metres = OUT.step; metres < OUT.most; metres += OUT.step)
      if (WAYS_OUT.some((out) => isWayOut(metres, out))) return;
  };
  /** What it would look at. */
  const goalOf = () => {
    const angle = round + seen.round;
    const flat =
      1 - MathUtils.smoothstep(RISE + seen.up + lift, RISE, LOOKS.steep);
    const ahead = LOOKS.ahead * flat * Math.min(1, length / LOOKS.from);
    return new Vector3(
      at.x + Math.sin(angle) * ahead,
      at.y + LOOKS.above,
      at.z + Math.cos(angle) * ahead,
    );
  };
  const eyeOf = () => head().addScaledVector(direction(round, lift), length);
  const settle = (distance: number) => {
    lift = neededLift(head(), round, distance, false);
    const free = reach(head(), direction(round, lift), distance, false);
    length = Math.max(NEAREST, free.metres);
    stayOut(head());
    facing = goalOf().sub(eyeOf());
  };
  settle(look.distance);

  return {
    advance(
      seconds,
      { position, heading, speed, bend },
      { distance, ...looking },
    ) {
      seen = { round: looking.round, up: looking.up };
      const moved = Math.hypot(position.x - at.x, position.z - at.z);
      at.x = position.x;
      at.z = position.z;
      if (moved > PUT) {
        at.y = position.y;
        round = heading;
        return settle(distance);
      }
      at.y += (position.y - at.y) * eased(seconds, PACE.height);
      // Backing up it stays on its side of him.
      if (speed >= 0) round = swing(round, heading, seconds);

      const from = head();
      const pastThin = crossed < THIN.seconds;
      let goal = neededLift(from, round, distance, pastThin);
      let free = distance;
      for (const later of FORESEEN) {
        const ahead = from.clone();
        ahead.x += Math.sin(heading) * speed * later;
        ahead.z += Math.cos(heading) * speed * later;
        const turned = heading + speed * bend * later;
        const angle = speed >= 0 ? swing(round, turned, later) : round;
        goal = Math.max(goal, neededLift(ahead, angle, distance, pastThin));
        const way = direction(angle, lift);
        free = Math.min(free, reach(ahead, way, distance, pastThin).metres);
      }
      // On the way down there may be an eave that it is above now.
      if (goal < lift) {
        const lower = Math.max(goal, lift - SINKS_BY);
        const { metres } = reach(
          from,
          direction(round, lower),
          distance,
          false,
        );
        if (metres < TOO_CLOSE) goal = lift;
      }
      const gap = goal - lift;
      const rise = gap * eased(seconds, gap > 0 ? PACE.rise : PACE.sink);
      const most = MOST.rise * seconds;
      lift += MathUtils.clamp(rise, -most, most);

      const now = reach(from, direction(round, lift), distance, pastThin);
      const blocked = now.past || (!pastThin && now.metres < distance);
      crossed = blocked ? crossed + seconds : 0;
      free = Math.max(NEAREST, Math.min(free, now.metres));
      const closer = (length - free) * eased(seconds, PACE.closer);
      length -=
        free < length
          ? Math.min(closer, MOST.closer * seconds)
          : (length - free) * eased(seconds, PACE.back);
      stayOut(from);
      const wanted = goalOf().sub(eyeOf());
      const turn = facing.angleTo(wanted);
      const share = Math.min(1, (MOST.turn * seconds) / Math.max(turn, 1e-6));
      facing = facing
        .normalize()
        .lerp(wanted.clone().normalize(), share)
        .setLength(wanted.length());
    },
    shot(aspect) {
      const eye = eyeOf();
      const view = MathUtils.lerp(
        VIEW.usual,
        VIEW.upright,
        uprightShare(aspect),
      );
      return {
        eye,
        target: eye.clone().add(facing),
        focus: length,
        fstop: FSTOP,
        tall: Math.tan(MathUtils.degToRad(view / 2)),
      };
    },
  };
}

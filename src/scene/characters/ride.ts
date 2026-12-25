/** The scooter's trip round the road loop, from its parked spot onto the lane and on without a stop. */
import { Group, MathUtils, type Object3D, Vector3 } from "three";
import { z } from "zod";
import { nodeNamed } from "../static-parts";
import {
  besidePath,
  type ClosedPath,
  closestDistance,
  createClosedPath,
  shortTurn,
} from "./closed-path";
import { LAYOUT } from "./load-characters";
import { createScarf } from "./scarf";

/** Metres per second. */
const SPEED = 3;
/** Times the speed while an answer streams. */
const RUSH = 1.8;
/** The sidecar hangs to the right, so the bike keeps this far left of the road's centre. */
const LANE = 0.38;
/** Seconds it stands at the start, while the page fades the picture in. */
const HOLD = 1.2;
/** Metres from the parked spot until it follows the lane. */
const PULL_OUT = 4;
/** WHEEL and WHEELS in art/characters/rider.py, before the rider's own scale. */
export const WHEEL_RADIUS = 0.25;
const WHEELBASE = 1.3;
const MOST_STEER = 0.45;
/** Between the hips and the saddle: leaning about it keeps the hands on the bars. */
const HIPS = new Vector3(0, 0.85, -0.3);
const LEAN = { perPull: 0.05, most: 0.12 };

const PARTS_ON_WHEELS = ["rider-scooter", "rider-cat", "rider-flowers"];
const TORSO = ["rider-body", "rider-head", "rider-scarf"];
const WHEELS = ["rider-wheel-front", "rider-wheel-rear", "rider-wheel-sidecar"];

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
export async function loadRoad(signal?: AbortSignal) {
  const response = await fetch(LAYOUT, { signal: signal ?? null });
  if (!response.ok) throw new Error(`${LAYOUT} answered ${response.status}`);
  const json: unknown = await response.json();
  return { road: parseRoad(json), streetLamps: parseStreetLamps(json) };
}

/** Share of the gap closed in `delta` seconds, the same at any frame rate. */
function eased(delta: number, perSecond: number): number {
  return 1 - Math.exp(-delta * perSecond);
}

/** Where the rig is after a distance on the lane, starting exactly as it was parked. */
function createCourse(rider: Object3D, road: ClosedPath) {
  const lane = besidePath(road, LANE);
  const start = closestDistance(lane, rider.position);
  const first = lane.at(start);
  const gap = rider.position.clone().sub(first.position);
  // It rolls out the way it stands and then swings onto the lane.
  const aside = Math.tan(shortTurn(rider.rotation.y - first.heading));

  return (distance: number) => {
    const place = lane.at(start + distance);
    const u = Math.min(distance / PULL_OUT, 1);
    const left = aside * PULL_OUT * u * (1 - u) ** 2;
    const drift = aside * (1 - u) * (1 - 3 * u);
    const settled = MathUtils.smoothstep(u, 0, 1);
    place.position.addScaledVector(gap, 1 - settled);
    place.position.x += Math.cos(place.heading) * left;
    place.position.z -= Math.sin(place.heading) * left;
    place.heading += Math.atan(drift);
    if (u < 1)
      place.bend += (aside * (6 * u - 4)) / PULL_OUT / (1 + drift ** 2);
    place.slope *= settled;
    return place;
  };
}

export interface Ride {
  /** Metres once around the lane it drives. */
  lap: number;
  /** Puts it back along the lane at full speed, so far that it passes its parked spot in `seconds`. */
  driveIn(seconds: number): void;
  update(time: number, delta: number, energy: number): void;
}

export function createRide(rider: Object3D, road: ClosedPath): Ride {
  rider.rotation.order = "YXZ";
  const course = createCourse(rider, road);
  const lap = besidePath(road, LANE).length;

  const torso = new Group();
  torso.position.copy(HIPS);
  rider.add(torso);
  rider.updateWorldMatrix(true, true);
  for (const name of TORSO) torso.attach(nodeNamed(rider, name));
  const shaken = [
    ...PARTS_ON_WHEELS.map((name) => nodeNamed(rider, name)),
    torso,
  ].map((part) => ({ part, rest: part.position.y }));

  const wheels = WHEELS.map((name) => {
    const wheel = nodeNamed(rider, name);
    wheel.rotation.order = "YXZ";
    return wheel;
  });
  const frontWheel = nodeNamed(rider, "rider-wheel-front");
  const cat = nodeNamed(rider, "rider-cat");
  const head = nodeNamed(rider, "rider-head");
  const scarf = nodeNamed(rider, "rider-scarf");
  const scarfEnd = createScarf(scarf);
  const headTurn = head.rotation.y;
  const scarfTurn = scarf.rotation.y;
  const radius = WHEEL_RADIUS * rider.scale.x;
  const wheelbase = WHEELBASE * rider.scale.x;

  const before = new Vector3();
  let parked = HOLD;
  let distance = 0;
  let speed = 0;
  let steer = 0;
  let lean = 0;
  let idle = 0;
  let flutter = 0;

  return {
    lap,
    driveIn(seconds) {
      parked = 0;
      speed = SPEED;
      // A lap short of where it was parked, so it is past the pull-out and on the lane.
      distance = lap - SPEED * seconds;
    },
    update(time, delta, energy) {
      parked = Math.max(0, parked - delta);
      const pace = parked > 0 ? 0 : SPEED * (1 + energy * (RUSH - 1));
      speed += (pace - speed) * eased(delta, 1.4);
      distance += speed * delta;
      const { position, heading, slope, bend } = course(distance);
      before.copy(rider.position);
      rider.position.copy(position);
      rider.rotation.y = heading;
      rider.rotation.x = -Math.atan(slope);

      // Rolling without slipping, by what the rig moved.
      const roll = before.distanceTo(position) / radius;
      for (const wheel of wheels) wheel.rotation.x += roll;
      // The bars turn as it gets going, not while it stands.
      const wanted = MathUtils.clamp(
        Math.atan(wheelbase * bend) * Math.min(1, speed),
        -MOST_STEER,
        MOST_STEER,
      );
      steer += (wanted - steer) * eased(delta, 6);
      frontWheel.rotation.y = steer;

      const pull = MathUtils.clamp(
        LEAN.perPull * speed ** 2 * bend,
        -LEAN.most,
        LEAN.most,
      );
      lean += (pull - lean) * eased(delta, 3);
      torso.rotation.z = -lean;
      cat.rotation.z = -lean * 0.7;

      // The engine shakes everything that sits on the wheels, more while an answer streams.
      idle += delta * (7 + energy * 12);
      const lift = Math.sin(idle) * (0.003 + energy * 0.004);
      for (const { part, rest } of shaken) part.position.y = rest + lift;
      head.rotation.y = headTurn + Math.sin(time * 0.5) * 0.06 + steer * 0.6;
      scarf.rotation.y =
        scarfTurn + Math.sin(time * (2.3 + energy * 2)) * 0.035;
      flutter += delta * (2 + speed * 2.6);
      scarfEnd.stream(speed, flutter);
    },
  };
}

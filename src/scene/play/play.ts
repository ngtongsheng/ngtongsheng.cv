/** Hands the rider to the visitor and back. Loaded only after the play button is pressed. */
import layout from "../../../public/scene/land/layout.json";
import type { Shot } from "../camera";
import type { Body } from "../characters/body";
import { besidePath } from "../characters/closed-path";
import { LANE, parseRoad } from "../characters/ride";
import { eased, type RigPose } from "../characters/rider-rig";
import type { Manifest } from "../load-scene";
import { type DriveKeys, listenForKeys } from "./drive-keys";
import { createDriveMap, type DriveMap } from "./drive-map";
import { createFlight } from "./flight";
import { createFollowCamera, type FollowCamera } from "./follow-camera";
import { type Footing, footingAt } from "./footing";
import { createLookAround } from "./look-around";
import { createRoadSand } from "./road-sand";
import { createScooter, type Scooter } from "./scooter";
import { LET_GO, withThumb } from "./steering";
import { createWayHome, type WayHome } from "./way-home";

const MAP = "/scene/land/drive-map.json";
/** How quickly he settles from the lane's own height to the map's, and tilts with the ground, per second. */
const SETTLE = 5;
const TILT = 10;
/** Metres above the ground from which a body is out of the scooter's way. */
const HIGH = 1;

export interface Play {
  /** Where he is off his lap, driven by the visitor or on the way back; null while he rides it. */
  readonly pose: RigPose | null;
  /** The camera is all the way behind him: nothing is seen from the orbit. */
  readonly near: boolean;
  /** From here on the visitor's steering counts, as soon as the camera is there. `shown` is where the rider is. */
  enter(shown: Readonly<RigPose>): void;
  /** The camera goes back to the orbit, and he to his lane. */
  leave(): void;
  /** Drives him to his lane until the visitor steers. */
  goHome(): void;
  /** Before the rider is shown: `shown` is where he was last, `bodies` are the people and animals. */
  drive(
    seconds: number,
    shown: Readonly<RigPose>,
    bodies?: readonly Body[],
  ): void;
  /** How much of the sun reaches him at a place, from 0 to 1. */
  sunAt(x: number, z: number): number;
  /** After the rider is shown. */
  follow(seconds: number, shown: Readonly<RigPose>): void;
  /** What the camera sees, given what it would see from the orbit. */
  shot(orbit: Shot, aspect: number): Shot;
}

/** From taking him off his lap to putting him back on it. */
interface Drive {
  scooter: Scooter;
  footing: Footing;
  /** How much higher than the map the lane had him. */
  above: number;
  pose: RigPose;
  /** Null while the visitor drives. */
  home: WayHome | null;
  /** People and animals have shut him in on his way home, so they are no walls for the rest of it. */
  through: boolean;
}

interface Visit {
  keys: DriveKeys;
  stopLooking(): void;
  /** What is still held from before does not count. */
  letGo: boolean;
}

export function createPlay(
  map: DriveMap,
  canvas: HTMLElement,
  reducedMotion: boolean,
  look: Manifest["look"],
): Play {
  const ground = { ...map, sandAt: createRoadSand(layout.road) };
  const lane = besidePath(parseRoad(layout), LANE);
  const flight = createFlight(reducedMotion);
  const around = createLookAround(canvas, reducedMotion);
  let visit: Visit | null = null;
  let drive: Drive | null = null;
  /** Until it is back at the orbit. */
  let camera: FollowCamera | null = null;

  /** As last told by `drive`, and the ways home round those of them that keep their place. */
  let neighbours: readonly Body[] = [];
  let ways: { round: readonly Body[]; map: Pick<DriveMap, "wayToRoad"> };
  const wayHome = () => {
    if (ways?.round !== neighbours)
      ways = {
        round: neighbours,
        map: map.keepingOff(
          // Nobody up on a roof or a shelf is in the way.
          neighbours.flatMap(({ x, y, z, keeps }) =>
            keeps && y - map.groundAt(x, z).y < HIGH ? [keeps] : [],
          ),
        ),
      };
    return createWayHome(ways.map, lane);
  };
  const takeOver = (from: Readonly<RigPose>): Drive => {
    const { position, heading, pitch, roll, speed } = from;
    const place = { x: position.x, z: position.z, heading };
    return {
      scooter: createScooter(ground, { ...place, speed, bend: 0 }),
      footing: { y: position.y, pitch, roll },
      above: position.y - footingAt(map.groundAt, place).y,
      pose: { ...from, position: position.clone() },
      home: null,
      through: false,
    };
  };
  const endVisit = () => {
    visit?.keys.dispose();
    visit?.stopLooking();
    visit = null;
  };
  /** What the visitor wants of him now; nothing while the camera is still on its way. */
  const wanted = () => {
    if (!visit) return LET_GO;
    const steering = withThumb(visit.keys.steering());
    const held = steering.ahead !== 0 || steering.turn !== 0;
    if (!held) visit.letGo = true;
    return visit.letGo && flight.share === 1 ? steering : LET_GO;
  };
  const move = (seconds: number, off: Drive, steering = LET_GO) => {
    const { scooter, footing, pose, through } = off;
    scooter.advance(
      seconds,
      steering,
      neighbours.filter(
        ({ x, y, z }) => !through && y - map.groundAt(x, z).y < HIGH,
      ),
    );
    const { x, z, heading, speed, bend } = scooter.motion;
    const under = footingAt(map.groundAt, scooter.motion);
    off.above *= 1 - eased(seconds, SETTLE);
    footing.y = under.y + off.above;
    footing.pitch += (under.pitch - footing.pitch) * eased(seconds, TILT);
    footing.roll += (under.roll - footing.roll) * eased(seconds, TILT);
    const { y, pitch, roll } = footing;
    const position = pose.position.clone().set(x, y, z);
    off.pose = { position, heading, pitch, roll, speed, bend };
  };

  return {
    get pose() {
      return drive?.pose ?? null;
    },
    get near() {
      return flight.share === 1;
    },
    enter(shown) {
      if (visit) return;
      visit = {
        keys: listenForKeys(),
        stopLooking: around.listen(),
        letGo: true,
      };
      if (camera) return;
      around.reset();
      camera = createFollowCamera(map, shown, around.look);
    },
    leave() {
      endVisit();
      if (drive) drive.home ??= wayHome();
    },
    goHome() {
      if (!visit) return;
      visit.letGo = false;
      if (drive) drive.home ??= wayHome();
    },
    sunAt: (x, z) => map.sunAt(look, x, z),
    drive(seconds, shown, bodies = neighbours) {
      neighbours = bodies;
      const steering = wanted();
      if (steering.ahead || steering.turn) {
        drive ??= takeOver(shown);
        drive.home = null;
        drive.through = false;
      }
      if (!drive) return;
      const { home, scooter } = drive;
      if (!home) return move(seconds, drive, steering);
      const next = home.steer(seconds, scooter.motion);
      // Nobody looks when he is put there from far away. The visitor's own camera goes with him.
      const unseen = visit !== null || flight.share === 0;
      if (home.state === "stuck" && !drive.through) {
        drive.through = true;
        drive.home = createWayHome(map, lane);
        move(seconds, drive, next);
      } else if (home.state === "stuck" && unseen) {
        const { x, z } = scooter.motion;
        console.warn(
          `The rider was stuck at ${x.toFixed(2)}, ${z.toFixed(2)} and was put on his lane`,
        );
        drive = null;
      } else if (home.state === "joined") drive = null;
      else move(seconds, drive, next);
    },
    follow(seconds, shown) {
      flight.advance(seconds, visit !== null);
      if (!visit && flight.share === 0) camera = null;
      around.advance(seconds, shown.speed);
      camera?.advance(seconds, shown, around.look);
    },
    shot(orbit, aspect) {
      return camera ? flight.shot(orbit, camera.shot(aspect)) : orbit;
    },
  };
}

/** Rejects when the map cannot be read. */
export async function loadPlay(
  canvas: HTMLElement,
  reducedMotion: boolean,
  look: Manifest["look"],
  signal: AbortSignal,
): Promise<Play> {
  const response = await fetch(MAP, { signal });
  if (!response.ok) throw new Error(`${MAP} answered ${response.status}`);
  const line = layout.road.line.map(
    ([x = 0, y = 0, z = 0]) => [x, y, z] as const,
  );
  const map = createDriveMap(await response.json(), line);
  return createPlay(map, canvas, reducedMotion, look);
}

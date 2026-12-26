import { readFile } from "node:fs/promises";
import { MathUtils, Vector3 } from "three";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import day from "../../../public/scene/corner/day.json" with { type: "json" };
import type { Shot } from "../camera";
import { stillBody } from "../characters/body";
import type { Cast } from "../characters/cast";
import { shortTurn } from "../characters/closed-path";
import { createRide, islandRoad, type Ride } from "../characters/ride";
import type { RigPose } from "../characters/rider-rig";
import { thingHeight } from "../clearance";
import { createOrbit } from "../orbit";
import { nodeNamed } from "../static-parts";
import { modelIn } from "../unpack-model";
import {
  fits,
  lane,
  loadNeighbours,
  map,
  openPlaces,
  random,
} from "./island-for-tests";
import { createPlay, type Play } from "./play";
import { outlineAt } from "./scooter";
import { holdThumb, LET_GO } from "./steering";

const FRAME = 1 / 60;
const { road } = islandRoad();
let file: Buffer<ArrayBuffer>;
let ride: Ride;
let cast: Cast;
/** Scene time, for those who walk about. */
let time = 0;
let onLap: boolean;

beforeAll(async () => {
  file = await readFile(`public/scene/corner/${day.files.model.file}`);
  cast = await loadNeighbours();
});
beforeEach(async () => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", new EventTarget());
  ride = createRide(
    nodeNamed(await modelIn(new Response(file)), "rider"),
    road,
  );
  ride.update(0, FRAME, 0);
  onLap = true;
});
afterEach(() => {
  holdThumb(LET_GO);
  vi.unstubAllGlobals();
});

const newPlay = (reducedMotion = false) =>
  createPlay(
    map,
    Object.assign(new EventTarget(), {
      clientWidth: 1000,
    }) as unknown as HTMLElement,
    reducedMotion,
    "day",
  );

/** One frame in the order of create-scene. */
function frame(play: Play, seconds = FRAME): Readonly<RigPose> {
  play.drive(seconds, ride.rig.pose, cast.bodies);
  const driven = play.pose;
  if (driven) ride.rig.show(driven, 0, seconds, 0);
  else {
    if (!onLap) ride.rejoin();
    ride.update(0, seconds, 0);
  }
  onLap = !driven;
  play.follow(seconds, ride.rig.pose);
  const { position, heading } = ride.rig.pose;
  time += seconds;
  const visitor = driven ? { x: position.x, z: position.z, heading } : null;
  cast.update(time, visitor, seconds);
  return ride.rig.pose;
}

function run(play: Play, seconds: number) {
  for (let passed = 0; passed < seconds; passed += FRAME) frame(play);
}

/** Drives him off somewhere, with the camera behind him. */
function putAt({ x, z, heading }: { x: number; z: number; heading: number }) {
  const position = new Vector3(x, map.groundAt(x, z).y, z);
  ride.rig.show(
    { position, heading, pitch: 0, roll: 0, speed: 0, bend: 0 },
    0,
    FRAME,
    0,
  );
}

describe("createPlay", () => {
  it("lets him ride on until the visitor steers, and only when the camera is there", () => {
    const play = newPlay();
    play.enter(ride.rig.pose);
    holdThumb({ ahead: 0, turn: 1 });
    run(play, 1.5);
    expect(play.near).toBe(false);
    expect(play.pose).toBeNull();
    holdThumb(LET_GO);
    run(play, 3);
    expect(play.near).toBe(true);
    expect(play.pose).toBeNull();
    const before = ride.rig.pose;
    holdThumb({ ahead: 1, turn: 0 });
    const after = frame(play);
    expect(play.pose).not.toBeNull();
    expect(after.position.distanceTo(before.position)).toBeLessThan(0.15);
    expect(after.speed).toBeCloseTo(before.speed, 0);
  });

  it("takes him back to his lane from anywhere, on into the lap without a jump", () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const next = random(9);
    let longest = 0;
    const clear = ({ x, z }: { x: number; z: number }) =>
      cast.bodies.every((body) => Math.hypot(x - body.x, z - body.z) > 2);
    for (const place of openPlaces(130, next).filter(clear).slice(0, 100)) {
      expect(fits(place)).toBe(true);
      const play = newPlay();
      putAt(place);
      play.enter(ride.rig.pose);
      run(play, 2.5);
      putAt(place);
      holdThumb({ ahead: 1, turn: 0 });
      frame(play);
      expect(play.pose).not.toBeNull();
      holdThumb(LET_GO);
      play.leave();
      const where = JSON.stringify(place);
      let seconds = 0;
      let on = 0;
      let before = ride.rig.pose;
      while (on < 3 && seconds < 90) {
        const puts = warned.mock.calls.length;
        const now = frame(play);
        if (warned.mock.calls.length > puts) before = now;
        expect(now.position.distanceTo(before.position), where).toBeLessThan(
          0.2,
        );
        expect(
          Math.abs(shortTurn(now.heading - before.heading)),
          where,
        ).toBeLessThan(play.pose ? 0.15 : 0.1);
        // Things in his way may stop him, the lane may not.
        if (!play.pose)
          expect(Math.abs(now.speed - before.speed), where).toBeLessThan(0.13);
        before = now;
        seconds += FRAME;
        if (!play.pose) on += FRAME;
      }
      longest = Math.max(longest, seconds);
      expect(play.pose, where).toBeNull();
      const off = Math.min(
        ...Array.from({ length: Math.ceil(lane.length * 10) }, (_, i) =>
          lane.at(i / 10).position.distanceTo(before.position),
        ),
      );
      expect(off, where).toBeLessThan(0.1);
    }
    expect(warned).not.toHaveBeenCalled();
    expect(longest).toBeLessThan(40);
  });

  it("gets home from beside everyone who is in the open", () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const next = random(23);
    let tried = 0;
    for (const body of cast.bodies) {
      // All ways round each of them, at about the length of the scooter.
      for (let i = 0, found = 0; i < 200 && found < 4; i++) {
        const turn = next() * 2 * Math.PI;
        const away = 1.4 + next() * 0.8;
        const place = {
          x: body.x + Math.sin(turn) * away,
          z: body.z + Math.cos(turn) * away,
          heading: next() * 2 * Math.PI,
        };
        const free = cast.bodies.every(({ x, z, radius }) =>
          outlineAt(place).every(
            (circle) =>
              Math.hypot(circle.x - x, circle.z - z) > circle.radius + radius,
          ),
        );
        if (!fits(place) || !free) continue;
        found++;
        tried++;
        const play = newPlay();
        putAt(place);
        play.enter(ride.rig.pose);
        run(play, 2.5);
        putAt(place);
        holdThumb({ ahead: 1, turn: 0 });
        frame(play);
        holdThumb(LET_GO);
        play.leave();
        for (let passed = 0; play.pose && passed < 90; passed += FRAME)
          frame(play);
        expect(play.pose, JSON.stringify(place)).toBeNull();
      }
    }
    expect(tried).toBeGreaterThan(30);
    expect(warned).not.toHaveBeenCalled();
  });

  it("goes through people and animals that shut him in", () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const place = { x: 4, z: 27, heading: 0 };
    const ring = Array.from({ length: 16 }, (_, i) => {
      const x = place.x + 1.9 * Math.sin((i * Math.PI) / 8);
      const z = place.z + 1.9 * Math.cos((i * Math.PI) / 8);
      return stillBody([x, map.groundAt(x, z).y, z], 0.35);
    });
    const { bodies } = cast;
    cast.bodies = ring;
    try {
      const play = newPlay();
      play.enter(ride.rig.pose);
      run(play, 2.5);
      putAt(place);
      holdThumb({ ahead: 1, turn: 0 });
      run(play, 1);
      holdThumb(LET_GO);
      play.goHome();
      let before = ride.rig.pose;
      for (let passed = 0; play.pose && passed < 40; passed += FRAME) {
        const now = frame(play);
        expect(now.position.distanceTo(before.position)).toBeLessThan(0.2);
        before = now;
      }
      expect(play.pose).toBeNull();
      expect(warned).not.toHaveBeenCalled();
    } finally {
      cast.bodies = bodies;
    }
  });

  it("goes home at a key's press, and the visitor's next steering ends it", () => {
    const play = newPlay();
    play.enter(ride.rig.pose);
    run(play, 2.5);
    putAt({ x: 4, z: 27, heading: 0 });
    holdThumb({ ahead: 1, turn: 0 });
    frame(play);
    play.goHome();
    // Still held from before: that is no new wish.
    run(play, 0.5);
    holdThumb(LET_GO);
    run(play, 20);
    expect(play.pose).toBeNull();
    holdThumb({ ahead: 1, turn: 1 });
    run(play, 1);
    expect(play.pose?.bend).toBeGreaterThan(0.1);
  });

  it("puts him on his lane when he is stuck, but only unseen", () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const shut = createPlay(
      {
        ...map,
        roomAt: () => ({ metres: -1, out: { x: 0, z: 0 } }),
      },
      new EventTarget() as HTMLElement,
      false,
      "day",
    );
    putAt({ x: 4, z: 27, heading: 0 });
    shut.enter(ride.rig.pose);
    for (let i = 0; i < 180; i++) shut.follow(FRAME, ride.rig.pose);
    holdThumb({ ahead: 1, turn: 0 });
    frame(shut);
    holdThumb(LET_GO);
    shut.leave();
    run(shut, 2.8);
    expect(shut.pose).not.toBeNull();
    // Once more without anybody in his way.
    run(shut, 4);
    expect(shut.pose).toBeNull();
    expect(warned).toHaveBeenCalledOnce();
  });

  it("flies in and out over everything, and turns back on the way", () => {
    for (const [zoom, turn] of [
      [-1, 0],
      [-1, 2],
      [-1, 4],
      [9, 0],
      [9, 3],
    ] as const) {
      const orbit = createOrbit({ reducedMotion: true });
      orbit.turnBy(turn);
      orbit.zoomBy(zoom);
      orbit.advance(FRAME);
      const from = orbit.shot(16 / 9);
      const play = newPlay();
      play.enter(ride.rig.pose);
      let before = from;
      let fastest = 0;
      const fly = (seconds: number) => {
        for (let passed = 0; passed < seconds; passed += FRAME) {
          frame(play);
          const shot: Shot = play.shot(from, 16 / 9);
          const { x, y, z } = shot.eye;
          expect(map.takenAt(x, y, z)).toBe(false);
          fastest = Math.max(fastest, shot.eye.distanceTo(before.eye));
          const away = Math.hypot(
            x - ride.rig.pose.position.x,
            z - ride.rig.pose.position.z,
          );
          if (away > 12) expect(y).toBeGreaterThan(thingHeight(x, z));
          before = shot;
        }
      };
      fly(1);
      const middle = before.eye.clone();
      play.leave();
      fly(0.1);
      expect(before.eye.distanceTo(middle)).toBeLessThan(15);
      fly(2);
      expect(before.eye.distanceTo(from.eye)).toBeLessThan(1e-6);
      play.enter(ride.rig.pose);
      fly(2.2);
      expect(play.near).toBe(true);
      expect(fastest).toBeLessThan(6);
    }
  });

  it("cuts with reduced motion", () => {
    const orbit = createOrbit({ reducedMotion: true }).shot(1);
    const play = newPlay(true);
    play.enter(ride.rig.pose);
    frame(play);
    expect(play.near).toBe(true);
    expect(
      play.shot(orbit, 1).eye.distanceTo(ride.rig.pose.position),
    ).toBeLessThan(9);
    play.leave();
    frame(play);
    expect(play.shot(orbit, 1)).toBe(orbit);
  });

  it("stays steady over slow frames", () => {
    const play = newPlay();
    play.enter(ride.rig.pose);
    for (let i = 0; i < 60; i++) frame(play, 0.05);
    const orbit = createOrbit({ reducedMotion: true }).shot(1);
    let before = play.shot(orbit, 1);
    for (let i = 0; i < 400; i++) {
      frame(play, 0.05);
      const shot = play.shot(orbit, 1);
      expect(shot.eye.distanceTo(before.eye)).toBeLessThan(1.5);
      expect(
        MathUtils.radToDeg(
          shot.target
            .clone()
            .sub(shot.eye)
            .angleTo(before.target.clone().sub(before.eye)),
        ),
      ).toBeLessThan(10);
      before = shot;
    }
  });
});

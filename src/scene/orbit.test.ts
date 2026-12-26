import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layout from "../../public/scene/land/layout.json" with { type: "json" };
import { createCamera } from "./camera";
import { thingHeight } from "./clearance";
import { createOrbit, MIDDLE, type Orbit, type ZoomLimit } from "./orbit";

const FRAME = 1 / 60;
const DESKTOP = 16 / 9;
const PHONE = 400 / 850;

function run(orbit: Orbit, seconds: number) {
  for (let gone = FRAME / 2; gone < seconds; gone += FRAME)
    orbit.advance(FRAME);
}

const still = () => createOrbit({ reducedMotion: true });
const live = () => createOrbit({ reducedMotion: false });

/** Out to the whole island, one step from where it starts. */
function fromAfar(orbit: Orbit) {
  orbit.zoomBy(-1);
  run(orbit, 3);
  return orbit;
}

/** Counter-clockwise from the south, seen from above. */
function angleOf(orbit: Orbit) {
  const { eye, target } = orbit.shot(DESKTOP);
  return Math.atan2(eye.x - target.x, eye.z - target.z);
}

const distanceOf = (orbit: Orbit, aspect = DESKTOP) => {
  const { eye, target } = orbit.shot(aspect);
  return eye.distanceTo(target);
};

function isOnIsland({ x, z }: Vector3) {
  let inside = false;
  for (const [i, [ax = 0, , az = 0]] of layout.rim.entries()) {
    const [bx = 0, , bz = 0] = layout.rim[(i + 1) % layout.rim.length] ?? [];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax)
      inside = !inside;
  }
  return inside;
}

/** The same numbers on every run. */
function dice(seed: number) {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Where a place is in the picture, both ways from -1 to 1. */
function seen(orbit: Orbit, place: Vector3, aspect: number, x = 0, y = 0) {
  const { camera, aim } = createCamera();
  aim(orbit.shot(aspect), aspect, x, y);
  return place.clone().project(camera);
}

describe("coming back to it", () => {
  const zoomedTo = (place: { x: number; z: number }) => {
    const orbit = still();
    for (let step = 0; step < 9; step++) {
      const { x, y } = seen(orbit, new Vector3(place.x, 0, place.z), DESKTOP);
      orbit.zoomBy(1, { x, y, aspect: DESKTOP });
      orbit.advance(FRAME);
    }
    return orbit;
  };

  it("is as it was when it was close to a place, or far away", () => {
    const [x = 0, , z = 0] = layout.places.cafe.at;
    for (const orbit of [still(), zoomedTo({ x, z })]) {
      const before = orbit.shot(DESKTOP);
      orbit.resume();
      orbit.advance(FRAME);
      expect(orbit.shot(DESKTOP).eye.distanceTo(before.eye)).toBeLessThan(0.01);
    }
  });

  it("is as at the start when it was close to bare ground", () => {
    const orbit = zoomedTo({ x: 12, z: 34 });
    orbit.resume();
    expect(distanceOf(orbit)).toBeCloseTo(distanceOf(still()), 1);
  });
});

describe("turning", () => {
  it("starts in the south and goes round counter-clockwise in 126 s", () => {
    const orbit = live();
    expect(angleOf(orbit)).toBeCloseTo(0, 6);
    const start = orbit.shot(DESKTOP).eye;
    run(orbit, 31.4);
    // A quarter later it is in the east.
    expect(angleOf(orbit)).toBeCloseTo(Math.PI / 2, 1);
    run(orbit, 40 * Math.PI - 31.4);
    expect(orbit.shot(DESKTOP).eye.distanceTo(start)).toBeLessThan(0.5);
  });

  it("pauses for a gesture and comes back softly about 4 s later", () => {
    const orbit = live();
    run(orbit, 1);
    orbit.turnBy(0.3);
    run(orbit, 1.5);
    const rested = angleOf(orbit);
    run(orbit, 2);
    expect(angleOf(orbit)).toBeCloseTo(rested, 3);
    run(orbit, 1);
    const speed = () => {
      const before = angleOf(orbit);
      run(orbit, 0.1);
      return (angleOf(orbit) - before) / 0.1;
    };
    expect(speed()).toBeLessThan(0.025);
    run(orbit, 8);
    expect(speed()).toBeCloseTo(0.05, 3);
  });

  it("stands still while held, however long", () => {
    const orbit = live();
    orbit.hold(true);
    run(orbit, 2);
    const rested = angleOf(orbit);
    run(orbit, 20);
    expect(angleOf(orbit)).toBeCloseTo(rested, 4);
    orbit.hold(false);
    run(orbit, 10);
    expect(angleOf(orbit)).toBeGreaterThan(rested + 0.1);
  });

  it("stays still when nearer than half way, until the visitor zooms out", () => {
    const orbit = live();
    orbit.zoomBy(5);
    run(orbit, 5);
    const rested = angleOf(orbit);
    run(orbit, 20);
    expect(angleOf(orbit)).toBeCloseTo(rested, 4);
    orbit.zoomBy(-4);
    run(orbit, 10);
    expect(angleOf(orbit)).toBeGreaterThan(rested + 0.1);
  });

  it("does not jump after a long hidden tab", () => {
    const orbit = live();
    run(orbit, 1);
    const before = orbit.shot(DESKTOP).eye;
    orbit.advance(3600);
    expect(orbit.shot(DESKTOP).eye.distanceTo(before)).toBeLessThan(1);
  });
});

describe("reduced motion", () => {
  it("never moves by itself", () => {
    const orbit = still();
    const before = orbit.shot(DESKTOP).eye;
    run(orbit, 30);
    expect(orbit.shot(DESKTOP).eye.distanceTo(before)).toBe(0);
    orbit.zoomBy(1);
    orbit.advance(FRAME);
    const zoomed = orbit.shot(DESKTOP).eye;
    expect(zoomed.distanceTo(before)).toBeGreaterThan(10);
    run(orbit, 30);
    expect(orbit.shot(DESKTOP).eye.distanceTo(zoomed)).toBe(0);
  });
});

describe("zooming", () => {
  // Stretches of road where the camera is not lifted: south past the cafe, the shops and east under the highland.
  it.each([
    [DESKTOP, 24],
    [DESKTOP, 48],
    [DESKTOP, 90],
    [PHONE, 30],
  ])(
    "keeps what is under the pointer there, %f, road point %i",
    (aspect, i) => {
      const orbit = live();
      orbit.hold(true);
      const place = new Vector3().fromArray(layout.road.line[i] ?? []);
      run(orbit, 2);
      const before = seen(orbit, place, aspect);
      for (let step = 0; step < 9; step++) {
        orbit.zoomBy(1, { x: before.x, y: before.y, aspect });
        run(orbit, 0.1);
      }
      run(orbit, 2);
      expect(distanceOf(orbit)).toBeLessThan(20);
      const after = seen(orbit, place, aspect);
      expect(Math.abs(after.x - before.x)).toBeLessThan(0.1);
      expect(Math.abs(after.y - before.y)).toBeLessThan(0.1);
    },
  );

  it("goes to the thing under the pointer, not to the ground behind it", () => {
    const orbit = still();
    const { at, height } = layout.places.windmill;
    const [x = 0, y = 0, z = 0] = at;
    const spot = seen(orbit, new Vector3(x, y + height / 2, z), DESKTOP);
    for (let step = 0; step < 9; step++) {
      orbit.zoomBy(1, { x: spot.x, y: spot.y, aspect: DESKTOP });
      orbit.advance(FRAME);
    }
    const { target } = orbit.shot(DESKTOP);
    expect(Math.hypot(target.x - x, target.z - z)).toBeLessThan(4);
  });

  it("holds on to it when the camera rises over what stands in front", () => {
    const orbit = still();
    // From the west the workshop is behind the record shop, from the east it is the other way round.
    orbit.turnBy((3 * Math.PI) / 2);
    orbit.advance(FRAME);
    const { at } = layout.places["record-shop"];
    const [x = 0, y = 0, z = 0] = at;
    const spot = seen(orbit, new Vector3(x, y + 1, z), DESKTOP);
    for (let step = 0; step < 9; step++) {
      orbit.zoomBy(1, { x: spot.x, y: spot.y, aspect: DESKTOP });
      orbit.advance(FRAME);
    }
    const { target } = orbit.shot(DESKTOP);
    expect(Math.hypot(target.x - x, target.z - z)).toBeLessThan(6);
  });

  it("comes about 12 m near, flatter than at rest", () => {
    const orbit = still();
    const rise = () => {
      const { eye, target } = orbit.shot(DESKTOP);
      return Math.asin((eye.y - target.y) / eye.distanceTo(target));
    };
    const resting = rise();
    orbit.zoomBy(9, { x: -0.1, y: -0.25, aspect: DESKTOP });
    orbit.advance(FRAME);
    expect(distanceOf(orbit)).toBeGreaterThan(11);
    expect(distanceOf(orbit)).toBeLessThan(14);
    expect(rise()).toBeLessThan(resting);
  });

  it("starts one step in: one out reaches the whole island, eight in the end", () => {
    let limit: ZoomLimit = null;
    const orbit = createOrbit({
      reducedMotion: true,
      onZoomLimit: (next) => {
        limit = next;
      },
    });
    const start = distanceOf(orbit);
    orbit.zoomBy(-1);
    orbit.advance(FRAME);
    expect(limit).toBe("out");
    expect(distanceOf(orbit)).toBeGreaterThan(start * 1.2);
    orbit.zoomBy(1);
    orbit.advance(FRAME);
    expect(limit).toBeNull();
    expect(distanceOf(orbit)).toBeCloseTo(start);
    for (let step = 0; step < 7; step++) orbit.zoomBy(1);
    expect(limit).toBeNull();
    orbit.zoomBy(1);
    expect(limit).toBe("in");
    for (let step = 0; step < 8; step++) orbit.zoomBy(-1);
    expect(limit).toBeNull();
    orbit.zoomBy(-1);
    expect(limit).toBe("out");
  });

  it("goes toward the edge of the island when the pointer is on the sky", () => {
    const orbit = fromAfar(still());
    // Nearer than this, the windmill comes under the pointer.
    for (let step = 0; step < 5; step++) {
      orbit.zoomBy(1, { x: 0.9, y: 0.95, aspect: DESKTOP });
      orbit.advance(FRAME);
    }
    const { target } = orbit.shot(DESKTOP);
    expect(isOnIsland(target)).toBe(true);
    expect(target.x).toBeGreaterThan(MIDDLE.x + 5);
    expect(target.z).toBeLessThan(MIDDLE.z);
  });

  it("leads back to the middle on the way out", () => {
    const orbit = fromAfar(live());
    orbit.zoomBy(5, { x: 0.5, y: -0.3, aspect: DESKTOP });
    run(orbit, 2);
    const away = () => {
      const { target } = orbit.shot(DESKTOP);
      return Math.hypot(target.x - MIDDLE.x, target.z - MIDDLE.z);
    };
    let last = away();
    expect(last).toBeGreaterThan(5);
    for (let step = 0; step < 5; step++) {
      orbit.zoomBy(-1, { x: -0.8, y: 0.2, aspect: DESKTOP });
      run(orbit, 2);
      expect(away()).toBeLessThan(last);
      last = away();
    }
    expect(last).toBeCloseTo(0, 3);
  });

  it.each([1, 2, 3])("keeps its limits in 1000 random gestures, %i", (seed) => {
    const roll = dice(seed);
    const orbit = fromAfar(live());
    const far = [DESKTOP, 0.9, PHONE].map((aspect) =>
      distanceOf(orbit, aspect),
    );
    for (let gesture = 0; gesture < 1000; gesture++) {
      const kind = roll();
      if (kind < 0.2) orbit.turnBy((roll() - 0.5) * 4);
      else if (kind < 0.3) orbit.hold(roll() < 0.5);
      else if (kind < 0.4) orbit.zoomBy((roll() - 0.5) * 20);
      else
        orbit.zoomBy((roll() - 0.45) * 4, {
          x: roll() * 2 - 1,
          y: roll() * 2 - 1,
          aspect: [DESKTOP, 0.9, PHONE][Math.floor(roll() * 3)] ?? 1,
        });
      orbit.advance(roll() * 0.2);
      for (const [i, aspect] of [DESKTOP, 0.9, PHONE].entries()) {
        const shot = orbit.shot(aspect);
        const distance = shot.eye.distanceTo(shot.target);
        // Over tall things the camera is lifted, a little farther than the zoom says.
        expect(distance).toBeGreaterThan(11);
        expect(distance).toBeLessThan((far[i] ?? 0) + 1e-6);
        expect(isOnIsland(shot.target)).toBe(true);
        // As low as the lean toward the pointer takes it.
        const { camera, aim } = createCamera();
        aim(shot, aspect, 0, -0.5);
        const { x, y, z } = camera.position;
        // Above the thing itself even with the pointer at the top of the window.
        expect(y).toBeGreaterThan(thingHeight(x, z) + 0.5);
      }
    }
  });
});

/** The highest thing within 1.5 m of a place, plus 1.5 m, straight from the map. */
function allowedAt(x: number, z: number) {
  let highest = 0;
  for (let east = -2; east <= 2; east++)
    for (let south = -2; south <= 2; south++) {
      const [cx, cz] = [Math.floor(x) + east, Math.floor(z) + south];
      const gap = Math.hypot(
        Math.max(cx - x, 0, x - cx - 1),
        Math.max(cz - z, 0, z - cz - 1),
      );
      if (gap <= 1.5)
        highest = Math.max(highest, thingHeight(cx + 0.5, cz + 0.5));
    }
  return highest + 1.5;
}

describe("never enters anything", () => {
  it("stays above everything, turns without a jerk, from every side and distance", () => {
    const roll = dice(7);
    let lowest = Number.POSITIVE_INFINITY;
    let most = 0;
    for (let target = 0; target < 60; target++) {
      const orbit = still();
      const aspect = target % 3 === 0 ? PHONE : DESKTOP;
      const spot = { x: roll() * 1.6 - 0.8, y: roll() - 0.6, aspect };
      orbit.turnBy(roll() * 2 * Math.PI);
      orbit.advance(FRAME);
      for (let distance = 0; distance < 10; distance++) {
        for (let side = 0; side < 36; side++) {
          const { eye } = orbit.shot(aspect);
          lowest = Math.min(lowest, eye.y - allowedAt(eye.x, eye.z));
          // Degree by degree through this tenth of the turn. The way round is as long as the camera is far, so
          // only the way up and down can jerk.
          for (let degree = 0; degree < 10; degree++) {
            const before = orbit.shot(aspect).eye.y;
            orbit.turnBy(Math.PI / 180);
            orbit.advance(FRAME);
            most = Math.max(most, Math.abs(orbit.shot(aspect).eye.y - before));
          }
        }
        orbit.zoomBy(1, spot);
        orbit.advance(FRAME);
      }
    }
    expect(lowest).toBeGreaterThanOrEqual(0);
    expect(most).toBeLessThan(0.5);
  });
});

describe("seeing the target", () => {
  it("looks over whatever stands close in front of the nearest camera, from every side", () => {
    const roll = dice(11);
    for (let target = 0; target < 60; target++) {
      const orbit = still();
      orbit.turnBy(roll() * 2 * Math.PI);
      orbit.advance(FRAME);
      orbit.zoomBy(9, {
        x: roll() * 1.6 - 0.8,
        y: roll() - 0.6,
        aspect: DESKTOP,
      });
      for (let side = 0; side < 72; side++) {
        orbit.turnBy(Math.PI / 36);
        orbit.advance(FRAME);
        const { eye, target: at } = orbit.shot(DESKTOP);
        const away = Math.hypot(eye.x - at.x, eye.z - at.z);
        // There it gives up: it never looks down from straight above.
        if (eye.y - at.y > away * Math.tan(Math.PI / 3) - 0.3) continue;
        for (const share of [0.6, 0.7, 0.8, 0.9]) {
          const { x, y, z } = at.clone().lerp(eye, share);
          expect(y).toBeGreaterThan(thingHeight(x, z) - 0.01);
        }
      }
    }
  });
});

describe("the whole island", () => {
  const rim = layout.rim.map(([x = 0, y = 0, z = 0]) => new Vector3(x, y, z));
  const tops = (["windmill", "great-tree"] as const).map((name) => {
    const { at, height } = layout.places[name];
    const [x = 0, y = 0, z = 0] = at;
    return new Vector3(x, y + height, z);
  });

  // How low the rim may reach: the top of the chat with its first message, on a page of this size.
  it.each([
    { name: "a desktop", aspect: DESKTOP, chat: 1 - (2 * 824) / 1080 },
    { name: "a phone", aspect: PHONE, chat: 1 - (2 * 512) / 850 },
    { name: "a narrow phone", aspect: 360 / 800, chat: -1 },
    { name: "a tablet", aspect: 820 / 1180, chat: -1 },
    { name: "a square", aspect: 0.9, chat: -1 },
    { name: "a very wide window", aspect: 21 / 9, chat: -1 },
  ])("fits on $name from every side", ({ aspect, chat }) => {
    const orbit = fromAfar(still());
    for (let side = 0; side < 36; side++) {
      for (const lean of [-0.5, 0, 0.5])
        for (const place of rim) {
          const { x, y } = seen(orbit, place, aspect, 0, lean);
          expect(Math.abs(x)).toBeLessThan(1);
          expect(y).toBeLessThan(1);
          expect(y).toBeGreaterThan(chat);
        }
      for (const top of tops)
        expect(seen(orbit, top, aspect).y).toBeLessThan(1);
      orbit.turnBy(Math.PI / 18);
      orbit.advance(FRAME);
    }
  });
});

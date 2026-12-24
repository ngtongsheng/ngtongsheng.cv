import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { Box2, Matrix4, Quaternion, Vector2, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import day from "../../../public/scene/corner/day.json" with { type: "json" };
import { createCamera, viewNamed } from "../camera";
import castList from "./cast.json" with { type: "json" };
import { createClosedPath } from "./closed-path";
import { birdPlace, droneDistance, flutter } from "./flyers";
import { parseCast } from "./load-characters";

const { birds, drone } = parseCast(castList);
/** Half of what the drone and a bird of the V take up. */
const DRONE_REACH = 0.7;
const BIRD_REACH = 0.7;

type Clear = (typeof drone.clear)[number];

/** How far under its allowed height a flight gets at worst; positive is a hit. */
function shortfall(at: Vector3, clear: Clear[], reach: number): number {
  return Math.max(
    ...clear.map(({ at: [x, z], radius, height }) =>
      Math.hypot(at.x - x, at.z - z) <= radius + reach ? height - at.y : -1,
    ),
  );
}

interface Layout {
  places: Record<
    string,
    { at: [number, number, number]; radius: number; height: number }
  >;
}

async function layout(): Promise<Layout> {
  return JSON.parse(await readFile("public/scene/land/layout.json", "utf8"));
}

describe("the birds", () => {
  const route = createClosedPath(birds.path);

  it("keep the whole V above the heights in the cast", () => {
    for (let flown = 0; flown < route.length; flown += 0.25)
      for (let i = 0; i < birds.count; i++) {
        const { position } = birdPlace(route, i, flown);
        expect(
          shortfall(position, birds.clear, BIRD_REACH),
        ).toBeLessThanOrEqual(0);
      }
  });

  it("are told to clear the great tree and the windmill", async () => {
    const { places } = await layout();
    const [island] = birds.clear;
    for (const name of ["great-tree", "windmill"]) {
      const place = places[name];
      if (!place || !island) throw new Error(`No ${name} to clear`);
      expect(island.height).toBeGreaterThan(place.at[1] + place.height + 1);
      const [x, z] = island.at;
      expect(Math.hypot(place.at[0] - x, place.at[2] - z)).toBeLessThan(
        island.radius,
      );
    }
  });
});

describe("the drone", () => {
  const route = createClosedPath(drone.path);
  const along = Array.from(
    { length: Math.ceil(route.length / 0.1) },
    (_, i) => route.at(i * 0.1).position,
  );

  it("stays above the heights in the cast", () => {
    for (const position of along)
      expect(shortfall(position, drone.clear, DRONE_REACH)).toBeLessThanOrEqual(
        0,
      );
  });

  it("clears every roof of the layout that it passes over by a metre", async () => {
    const { places } = await layout();
    const roofs = Object.entries(places).filter(([, { height }]) => height > 1);
    for (const position of along)
      for (const [name, { at, radius, height }] of roofs)
        if (
          Math.hypot(position.x - at[0], position.z - at[2]) <=
          radius + DRONE_REACH
        )
          expect(position.y, name).toBeGreaterThanOrEqual(at[1] + height + 1);
  });

  it("never gets in front of the cafe sign in the cafe view", async () => {
    const raw = gunzipSync(
      await readFile(`public/scene/corner/${day.files.model.file}`),
    );
    const { nodes } = JSON.parse(
      raw.subarray(20, 20 + raw.readUInt32LE(12)).toString(),
    );
    const node = nodes.find(
      ({ name }: { name: string }) => name === "cafe-sign",
    );
    const sign = new Matrix4().compose(
      new Vector3(...(node.translation as [number, number, number])),
      new Quaternion(...(node.rotation as [number, number, number, number])),
      new Vector3(1, 1, 1),
    );
    const { width, height } = node.extras;
    const board = [-1, 1].flatMap((right) =>
      [-1, 1].map((up) =>
        new Vector3((right * width) / 2, 0, (up * height) / 2).applyMatrix4(
          sign,
        ),
      ),
    );
    const view = createCamera(viewNamed(null));
    const corners = [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((y) =>
        [-1, 1].map((z) => new Vector3(x, y * 0.5, z).multiplyScalar(0.7)),
      ),
    );
    const point = new Vector3();
    const onScreen = (points: Vector3[]) =>
      new Box2().setFromPoints(
        points.map((spot) => {
          point.copy(spot).project(view.camera);
          return new Vector2(point.x, point.y);
        }),
      );
    for (const aspect of [16 / 9, 1.2, 0.5])
      for (const [x, y] of [
        [0, 0],
        [-0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
        [0.5, -0.5],
      ] as const) {
        view.resize(aspect);
        view.aim(x, y);
        const eye = view.camera.position;
        const signBox = onScreen(board);
        const reach = eye.distanceTo(new Vector3().setFromMatrixPosition(sign));
        for (const position of along) {
          if (position.distanceTo(eye) > reach) continue;
          // Behind the eye there is nothing to see.
          point.copy(position).applyMatrix4(view.camera.matrixWorldInverse);
          if (point.z > -1) continue;
          const box = onScreen(
            corners.map((corner) => corner.clone().add(position)),
          );
          expect(box.intersectsBox(signBox)).toBe(false);
        }
      }
  });

  it("dawdles at the cafe and always moves on", () => {
    const length = route.length;
    const lap = length / drone.speed;
    let before = droneDistance(length, drone.speed, 0);
    let slowest = Number.POSITIVE_INFINITY;
    let fastest = 0;
    for (let time = 0.5; time < lap; time += 0.5) {
      const now = droneDistance(length, drone.speed, time);
      slowest = Math.min(slowest, now - before);
      fastest = Math.max(fastest, now - before);
      before = now;
    }
    expect(slowest).toBeGreaterThan(0);
    expect(fastest).toBeGreaterThan(slowest * 3);
  });
});

describe("a butterfly", () => {
  it("stays within a metre of its haunt, above the flowers", () => {
    const home = new Vector3(3, 0.1, -2);
    const at = new Vector3();
    for (let time = 0; time < 120; time += 0.1) {
      flutter(home, 5, time, at);
      expect(Math.hypot(at.x - home.x, at.z - home.z)).toBeLessThan(1.1);
      expect(at.y).toBeGreaterThan(home.y + 0.3);
      expect(at.y).toBeLessThan(home.y + 1.2);
    }
  });
});

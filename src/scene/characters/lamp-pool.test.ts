import { Color, PointLight, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createLampPool, type Lamp } from "./lamp-pool";

const lampAt = (x: number, strength = 4): Lamp => ({
  position: new Vector3(x, 0, 0),
  colour: new Color(1, 0.6, 0.3),
  strength,
});
const lightsOf = (pool: ReturnType<typeof createLampPool>) =>
  pool.lights.children.filter((light) => light instanceof PointLight);
const burning = (pool: ReturnType<typeof createLampPool>) =>
  lightsOf(pool)
    .filter(({ intensity }) => intensity > 0)
    .map(({ position }) => position.x)
    .sort((a, b) => a - b);

describe("createLampPool", () => {
  it("lights a few lamps at full strength from the first frame", () => {
    const pool = createLampPool([lampAt(1, 3), lampAt(2, 5)]);
    pool.update(0, [new Vector3(), new Vector3()], 1);
    expect(burning(pool)).toEqual([1, 2]);
    expect(lightsOf(pool).map(({ intensity }) => intensity)).toEqual(
      expect.arrayContaining([3, 5]),
    );
  });

  it("keeps the number of lights while the rider passes many lamps, and never pops one", () => {
    const pool = createLampPool(
      Array.from({ length: 60 }, (_, i) => lampAt(i * 3)),
    );
    const count = lightsOf(createLampPool([])).length;
    const rider = new Vector3();
    const home = new Vector3();
    const delta = 1 / 60;
    pool.update(delta, [rider, home], 1);
    for (let frame = 0; frame < 3000; frame++) {
      const before = lightsOf(pool).map((light) => ({
        intensity: light.intensity,
        x: light.position.x,
      }));
      rider.x += 3 * delta;
      pool.update(delta, [rider, home], 1);
      expect(lightsOf(pool)).toHaveLength(count);
      for (const [i, light] of lightsOf(pool).entries()) {
        const was = before[i];
        if (!was) throw new Error("A light is missing");
        expect(Math.abs(light.intensity - was.intensity)).toBeLessThan(0.2);
        if (light.position.x !== was.x) expect(was.intensity).toBeLessThan(0.2);
      }
    }
    const lit = burning(pool);
    expect(lit).toEqual(expect.arrayContaining([0, 150]));
  });
});

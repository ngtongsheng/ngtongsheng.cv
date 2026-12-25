import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  Texture,
  Vector3,
} from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type PicturedPart,
  picturedPart,
  sharpenParts,
} from "./sharp-pictures";

const bitmap = (): ImageBitmap => ({ width: 2, height: 2, close: vi.fn() });
const partAt = (name: string, away: (place: Vector3) => number) => {
  const soft = bitmap();
  const texture = new Texture(soft);
  const part: PicturedPart = {
    pictures: [{ texture, sharp: name }],
    distanceTo: away,
  };
  return { part, texture, soft };
};

let fetched: string[];
let made: ImageBitmap[];

beforeEach(() => {
  fetched = [];
  made = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      fetched.push(path);
      return new Response("", { status: path === "broken" ? 500 : 200 });
    }),
  );
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => {
      const image = bitmap();
      made.push(image);
      return image;
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sharpenParts", () => {
  const { signal } = new AbortController();

  it("takes the part nearest to where the camera looks by then", async () => {
    const east = partAt("east", (place) => Math.abs(10 - place.x));
    const west = partAt("west", (place) => Math.abs(-10 - place.x));
    const middle = partAt("middle", (place) => Math.abs(place.x));
    const place = new Vector3(8, 0, 0);
    await sharpenParts([west.part, middle.part, east.part], {
      target: () => place,
      replace: async () => {
        place.setX(-9);
      },
      signal,
    });
    expect(fetched).toEqual(["east", "west", "middle"]);
  });

  it("keeps the soft picture when the sharp one fails, and goes on", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = partAt("broken", () => 0);
    const whole = partAt("whole", () => 1);
    const replace = vi.fn(async () => {});
    await sharpenParts([broken.part, whole.part], {
      target: () => new Vector3(),
      replace,
      signal,
    });
    expect(broken.texture.image).toBe(broken.soft);
    expect(broken.soft.close).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledExactlyOnceWith(whole.texture, made[0]);
  });

  it("changes nothing after the scene has ended", async () => {
    const ended = new AbortController();
    const { part, texture, soft } = partAt("late", () => 0);
    const replace = vi.fn();
    vi.stubGlobal("createImageBitmap", async () => {
      ended.abort();
      const image = bitmap();
      made.push(image);
      return image;
    });
    await sharpenParts([part, partAt("next", () => 1).part], {
      target: () => new Vector3(),
      replace,
      signal: ended.signal,
    });
    expect(texture.image).toBe(soft);
    expect(replace).not.toHaveBeenCalled();
    expect(made[0]?.close).toHaveBeenCalledOnce();
    expect(fetched).toEqual(["late"]);
  });
});

describe("picturedPart", () => {
  it("measures metres to the nearest point, wherever the mesh is placed", () => {
    const geometry = new BufferGeometry().setAttribute(
      "position",
      new Float32BufferAttribute([1, 0, 0, 0, 0, 0], 3),
    );
    const solid = new Mesh(geometry);
    solid.name = "solid";
    solid.scale.setScalar(10);
    solid.position.set(5, 0, 0);
    const model = new Group().add(solid);
    model.updateMatrixWorld();
    const part = picturedPart(model, []);
    expect(part.distanceTo(new Vector3(18, 4, 0))).toBeCloseTo(5);
  });
});

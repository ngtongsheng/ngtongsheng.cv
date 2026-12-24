import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layout from "../../public/scene/land/layout.json" with { type: "json" };
import { createCamera, viewNamed } from "./camera";

describe("viewNamed", () => {
  it("looks through the camera of the layout, focused where the layout says", () => {
    const view = viewNamed("bookshop");
    expect(view.eye.toArray()).toEqual(layout.views.bookshop.position);
    expect(view.target.toArray()).toEqual(layout.views.bookshop.target);
    expect(view.focus).toBe(layout.views.bookshop.focus);
  });

  it.each([null, "", "nowhere", "toString"])(
    "shows the cafe for %j",
    (name) => {
      expect(viewNamed(name)).toEqual(viewNamed("cafe"));
    },
  );
});

describe("createCamera", () => {
  it("rests where the layout puts it", () => {
    const { camera, aim, resize } = createCamera(viewNamed("wide"));
    resize(16 / 9);
    aim(0, 0);
    for (const [i, value] of layout.views.wide.position.entries())
      expect(camera.position.getComponent(i)).toBeCloseTo(value, 5);
  });

  it("keeps the forest and the pond in the wide view of a phone", () => {
    const { camera, aim, resize } = createCamera(viewNamed("wide"));
    resize(400 / 850);
    aim(0, 0);
    // The west and east rim, in three.js axes.
    for (const rim of [new Vector3(-18.4, 0, 13), new Vector3(35.3, 0, 5)])
      expect(Math.abs(rim.project(camera).x)).toBeLessThan(1);
  });
});

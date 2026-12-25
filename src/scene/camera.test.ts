import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layout from "../../public/scene/land/layout.json" with { type: "json" };
import { createCamera, isViewName, restingShot } from "./camera";

const PHONE = 400 / 850;

function cameraOf(view: "wide" | "cafe", aspect: number) {
  const { camera, aim } = createCamera();
  aim(restingShot(view, aspect), aspect, 0, 0);
  return camera;
}

describe("isViewName", () => {
  it.each(["", "nowhere", "toString"])("does not know %j", (name) => {
    expect(isViewName(name)).toBe(false);
  });
});

describe("restingShot", () => {
  it("looks through the camera of the layout, focused where the layout says", () => {
    const shot = restingShot("bookshop", 16 / 9);
    expect(shot.eye.toArray()).toEqual(layout.views.bookshop.position);
    expect(shot.target.toArray()).toEqual(layout.views.bookshop.target);
    expect(shot.focus).toBeCloseTo(layout.views.bookshop.focus, 5);
  });

  it("uses the upright camera on a phone", () => {
    const shot = restingShot("cafe", PHONE);
    const { portrait } = layout.views.cafe;
    expect(shot.eye.toArray()).toEqual(portrait.position);
    expect(shot.tall).toBeCloseTo(18 / portrait.lens, 5);
  });

  it("changes between the two cameras without a jump", () => {
    let last = restingShot("wide", 0.7);
    for (let aspect = 0.7; aspect < 1.3; aspect += 0.005) {
      const shot = restingShot("wide", aspect);
      expect(shot.eye.distanceTo(last.eye)).toBeLessThan(1.5);
      expect(Math.abs(shot.tall - last.tall)).toBeLessThan(0.02);
      last = shot;
    }
  });
});

describe("createCamera", () => {
  it("rests where the layout puts it", () => {
    const camera = cameraOf("wide", 16 / 9);
    for (const [i, value] of layout.views.wide.position.entries())
      expect(camera.position.getComponent(i)).toBeCloseTo(value, 5);
  });

  it("keeps the forest and the pond in the wide view of a phone", () => {
    const camera = cameraOf("wide", PHONE);
    // The west and east rim, in three.js axes.
    for (const rim of [new Vector3(-18.4, 0, 13), new Vector3(35.3, 0, 5)])
      expect(Math.abs(rim.project(camera).x)).toBeLessThan(1);
  });
});

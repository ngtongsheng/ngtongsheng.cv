import { type PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layout from "../../../public/scene/land/layout.json";
import { createCamera, isViewName, restingShot } from "../camera";
import {
  CLOUD_ASPECT,
  CLOUD_DRIFT,
  type CloudPlace,
  cloudOrder,
  cloudPlaces,
} from "./clouds";

/** What a box that faces the camera covers on the screen, or null when it lies behind the camera. */
function covered(
  camera: PerspectiveCamera,
  middle: Vector3,
  halfWidth: number,
  halfHeight: number,
) {
  const seen = middle.clone().applyMatrix4(camera.matrixWorldInverse);
  if (seen.z > -camera.near) return null;
  const { elements } = camera.projectionMatrix;
  const x = ((elements[0] ?? 0) * seen.x) / -seen.z;
  const y = ((elements[5] ?? 0) * seen.y) / -seen.z;
  const wide = ((elements[0] ?? 0) * halfWidth) / -seen.z;
  const high = ((elements[5] ?? 0) * halfHeight) / -seen.z;
  // Only what is on the screen counts.
  const box = {
    left: Math.max(x - wide, -1),
    right: Math.min(x + wide, 1),
    low: Math.max(y - high, -1),
    top: Math.min(y + high, 1),
  };
  return box.left < box.right && box.low < box.top ? box : null;
}

function cloudsInFront(camera: PerspectiveCamera, cloud: CloudPlace) {
  const at = new Vector3(...cloud.at);
  const picture = covered(
    camera,
    at,
    cloud.width / 2 + CLOUD_DRIFT,
    cloud.width / 2 / CLOUD_ASPECT,
  );
  if (!picture) return [];
  return Object.entries(layout.places).flatMap(([name, place]) => {
    const [x = 0, y = 0, z = 0] = place.at;
    const middle = new Vector3(x, y + place.height / 2, z);
    if (camera.position.distanceTo(at) > camera.position.distanceTo(middle))
      return [];
    const box = covered(camera, middle, place.radius, place.height / 2);
    const overlaps =
      box &&
      box.left < picture.right &&
      picture.left < box.right &&
      box.low < picture.top &&
      picture.low < box.top;
    return overlaps ? [name] : [];
  });
}

describe("cloudPlaces", () => {
  it.each(Object.keys(layout.views).filter(isViewName))(
    "puts no cloud in front of a building in the view %s",
    (name) => {
      const { camera, aim } = createCamera();
      for (const aspect of [16 / 9, 0.5]) {
        const shot = restingShot(name, aspect);
        for (const x of [-0.5, 0, 0.5])
          for (const y of [-0.5, 0, 0.5]) {
            aim(shot, aspect, x, y);
            for (const cloud of cloudPlaces)
              expect(
                cloudsInFront(camera, cloud),
                `${cloud.shape} at ${cloud.at}`,
              ).toEqual([]);
          }
      }
    },
  );
});

describe("cloudOrder", () => {
  it("puts far clouds first and splits them at the nearer waterfall", () => {
    const eye = new Vector3(8, 36, 90);
    const falls = [new Vector3(27, -0.18, 31.3), new Vector3(35.3, 3.5, -2)];
    const { order, behind } = cloudOrder(eye, falls);
    const away = order.map(({ at }) => eye.distanceTo(new Vector3(...at)));
    expect(away).toEqual([...away].sort((a, b) => b - a));
    const fall = eye.distanceTo(new Vector3(27, -0.18, 31.3));
    expect(away.filter((metres) => metres >= fall)).toHaveLength(behind);
  });
});

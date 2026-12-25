import { type PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layout from "../../../public/scene/land/layout.json";
import { createCamera } from "../camera";
import { createOrbit } from "../orbit";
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

const PHONE = 412 / 915;

/** The camera after `steps` of zoom toward a spot of the picture, turned by `angle`. */
function shotRound(angle: number, aspect: number, steps = 0, x = 0, y = 0) {
  const orbit = createOrbit({ reducedMotion: true });
  orbit.turnBy(angle);
  orbit.advance(0);
  for (let step = 0; step < steps; step++) {
    orbit.zoomBy(1, { x, y, aspect });
    orbit.advance(0);
  }
  return orbit.shot(aspect);
}

const angles = Array.from({ length: 36 }, (_, i) => (i / 36) * 2 * Math.PI);

describe("cloudPlaces", () => {
  it.each([
    ["landscape", 16 / 9],
    ["portrait", PHONE],
  ])("puts no cloud in front of a building at any angle in %s", (_, aspect) => {
    const { camera, aim } = createCamera();
    for (const angle of angles)
      for (const x of [-0.5, 0, 0.5])
        for (const y of [-0.5, 0, 0.5]) {
          aim(shotRound(angle, aspect), aspect, x, y);
          for (const cloud of cloudPlaces)
            expect(
              cloudsInFront(camera, cloud),
              `${cloud.shape} at ${cloud.at}, camera at ${angle}`,
            ).toEqual([]);
        }
  });

  it("keeps every cloud below the grass", () => {
    const grass = Math.min(...layout.rim.map(([, y = 0]) => y));
    for (const { at, width } of cloudPlaces)
      expect(at[1] + width / 2 / CLOUD_ASPECT).toBeLessThan(grass);
  });

  it("keeps the camera out of the clouds, however it zooms", () => {
    for (const aspect of [16 / 9, PHONE])
      for (const angle of angles)
        for (const [x, y] of [
          [0, 0],
          [-0.9, 0],
          [0.9, 0],
          [0, -0.9],
          [0, 0.9],
        ])
          for (let steps = 0; steps <= 6; steps++) {
            const { eye } = shotRound(angle, aspect, steps, x, y);
            for (const { at, width } of cloudPlaces)
              expect(
                eye.distanceTo(new Vector3(...at)) - width / 2 - CLOUD_DRIFT,
              ).toBeGreaterThan(0);
          }
  });
});

describe("cloudOrder", () => {
  const pond = new Vector3(27, -0.18, 31.3);
  const highland = new Vector3(35.3, 3.5, -2);

  it("puts far clouds first and sets them apart at each waterfall, from every side", () => {
    for (const angle of angles) {
      const { eye } = shotRound(angle, 16 / 9);
      const { layers, falls } = cloudOrder(eye, [pond, highland]);
      const away = layers.map((layer) =>
        layer.map(({ at }) => eye.distanceTo(new Vector3(...at))),
      );
      expect(away.flat()).toHaveLength(cloudPlaces.length);
      expect(away.flat()).toEqual(away.flat().sort((a, b) => b - a));
      const [first = 0, second = 0] = falls.map((i) =>
        eye.distanceTo([pond, highland][i] ?? eye),
      );
      expect(first).toBeGreaterThanOrEqual(second);
      for (const metres of away[0] ?? [])
        expect(metres).toBeGreaterThanOrEqual(first);
      for (const metres of away[1] ?? []) {
        expect(metres).toBeLessThan(first);
        expect(metres).toBeGreaterThanOrEqual(second);
      }
      for (const metres of away[2] ?? []) expect(metres).toBeLessThan(second);
    }
  });

  it("draws a cloud between the two falls over the far one and under the near one", () => {
    const between = cloudPlaces.find(
      ({ at: [x, , z] }) => x > 40 && z > 0 && z < 30,
    );
    // From the south the highland is the far one, from the north the pond.
    for (const [z, far] of [
      [120, 1],
      [-100, 0],
    ] as const) {
      const eye = new Vector3(31, 40, z);
      const { layers, falls } = cloudOrder(eye, [pond, highland]);
      expect(falls[0]).toBe(far);
      expect(layers[1]).toContain(between);
    }
  });
});

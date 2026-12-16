import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createRandom, type Random } from "./shapes";
import { layCourses, type RoofFace, shingle } from "./shingles";

const coursing = { exposure: 0.2, width: 0.23, thickness: 0.045 };
/** Every shingle exactly the base width. */
const even: Random = {
  next: () => 0.5,
  pick: (list) => {
    const [first] = list;
    if (first === undefined) throw new Error("empty");
    return first;
  },
};

describe("layCourses", () => {
  const hip: RoofFace = { half: 2.1, slope: 2.1, closing: 0.74 };

  it("keeps every shingle inside a hip face, cut to its line", () => {
    const halfAt = (s: number) =>
      Math.max(0, hip.half - hip.closing * Math.max(s, 0));
    for (const { across, up, shape } of layCourses(
      hip,
      createRandom(3),
      coursing,
    )) {
      for (const x of shape.bottom)
        expect(Math.abs(across + x)).toBeLessThanOrEqual(halfAt(up) + 1e-6);
      for (const x of shape.top)
        expect(Math.abs(across + x)).toBeLessThanOrEqual(
          halfAt(up + shape.length) + 0.011,
        );
    }
  });

  it("covers the slope from just past the eave to the ridge", () => {
    const laid = layCourses(hip, createRandom(3), coursing);
    const reach = Math.max(...laid.map(({ up, shape }) => up + shape.length));
    expect(Math.min(...laid.map(({ up }) => up))).toBeLessThan(0);
    expect(reach).toBeGreaterThanOrEqual(hip.slope);
  });

  it("offsets each course by half a shingle from the one below", () => {
    const wall: RoofFace = { half: 2, slope: 0.4, closing: 0 };
    const joints = (course: number) =>
      layCourses(wall, even, coursing)
        .filter((laid) => laid.course === course)
        .map(({ across, shape }) => across + shape.bottom[0])
        .filter((x) => x > -1.9);
    const lower = joints(0);
    for (const joint of joints(1)) {
      const nearest = Math.min(...lower.map((x) => Math.abs(x - joint)));
      expect(nearest).toBeCloseTo(coursing.width / 2, 2);
    }
  });
});

describe("shingle", () => {
  const piece = shingle({
    bottom: [-0.11, 0.11],
    top: [-0.11, 0.11],
    length: 0.36,
    thickness: 0.045,
  });
  const position = piece.getAttribute("position");
  const colour = piece.getAttribute("color");
  const corners = Array.from({ length: position.count }, (_, i) => ({
    at: new Vector3().fromBufferAttribute(position, i),
    shade: colour.getX(i),
  }));

  it("is 32 triangles, cheaper than a bevelled box", () => {
    expect(position.count).toBe(32 * 3);
  });

  it("thins toward the top and darkens where the next course shades it", () => {
    const top = (z: number) =>
      corners.filter(({ at }) => at.y > 0 && Math.abs(at.z - z) < 1e-6);
    const butt = top(0);
    const head = top(-0.36);
    expect(Math.max(...head.map(({ at }) => at.y))).toBeLessThan(
      Math.min(...butt.map(({ at }) => at.y)),
    );
    expect(Math.max(...head.map(({ shade }) => shade))).toBeLessThan(
      Math.min(...butt.map(({ shade }) => shade)),
    );
  });
});

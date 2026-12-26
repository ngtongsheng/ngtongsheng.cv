import { describe, expect, it } from "vitest";
import { type CameraFrame, fitArea, viewAt } from "./camera";

const area = { x: 100, y: 100, width: 200, height: 100 };

describe("fitArea", () => {
  it("keeps an area that already has the shape of the box", () => {
    expect(fitArea(area, { width: 1000, height: 500 })).toEqual(area);
  });
  it("adds room above and below in a tall box, and at the sides in a flat one", () => {
    expect(fitArea(area, { width: 300, height: 300 })).toEqual({ x: 100, y: 50, width: 200, height: 200 });
    expect(fitArea(area, { width: 400, height: 100 })).toEqual({ x: 0, y: 100, width: 400, height: 100 });
  });
});

describe("viewAt", () => {
  const box = { width: 200, height: 100 };
  const next = { x: 0, y: 0, width: 800, height: 400 };
  const frames: CameraFrame[] = [
    { at: 0, area },
    { at: 2, area: next, seconds: 1 },
    { at: 2.5, area },
  ];

  it("starts and ends a move on the frames", () => {
    expect(viewAt(frames, -1, box)).toEqual(area);
    expect(viewAt(frames, 2, box)).toEqual(area);
    expect(viewAt(frames, 9, box)).toEqual(area);
  });
  it("finishes a move before the next one starts", () => {
    const view = viewAt(frames, 2.5 - 1e-6, box);
    expect(view.width).toBeCloseTo(800, 2);
    expect(viewAt(frames, 2.5, box).width).toBeCloseTo(800, 2);
  });
  it("keeps the shape of the box on the way", () => {
    const view = viewAt(frames, 2.2, box);
    expect(view.width / view.height).toBeCloseTo(2);
    expect(view.width).toBeGreaterThan(200);
    expect(view.width).toBeLessThan(800);
  });
});

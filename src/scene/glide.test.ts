import { describe, expect, it } from "vitest";
import layout from "../../public/scene/land/layout.json" with { type: "json" };
import { isViewName, restingShot, type Shot, type ViewName } from "./camera";
import { createTour, glideBetween } from "./glide";

const views = Object.keys(layout.views).filter(isViewName);
const pairs = views.flatMap((from) =>
  views.filter((to) => to !== from).map((to) => [from, to] as const),
);
const SHAPES = [16 / 9, 0.9, 400 / 850];

function expectSame(shot: Shot, other: Shot) {
  expect(shot.eye.distanceTo(other.eye)).toBeLessThan(1e-6);
  expect(shot.target.distanceTo(other.target)).toBeLessThan(1e-6);
  expect(shot.focus).toBeCloseTo(other.focus, 6);
  expect(shot.fstop).toBeCloseTo(other.fstop, 6);
  expect(shot.tall).toBeCloseTo(other.tall, 6);
}

describe("glideBetween", () => {
  it.each(pairs)("goes from %s to %s and the same way back", (from, to) => {
    const glide = glideBetween(from, to);
    const back = glideBetween(to, from);
    expect(back.seconds).toBe(glide.seconds);
    for (const aspect of SHAPES) {
      expectSame(glide.at(0, aspect), restingShot(from, aspect));
      expectSame(glide.at(1, aspect), restingShot(to, aspect));
      for (const time of [0.1, 0.35, 0.5, 0.8])
        expectSame(glide.at(time, aspect), back.at(1 - time, aspect));
    }
  });

  it.each(pairs)("starts and stops softly from %s to %s", (from, to) => {
    const glide = glideBetween(from, to);
    const step = (time: number) =>
      glide.at(time, 16 / 9).eye.distanceTo(glide.at(time + 0.01, 16 / 9).eye);
    const fastest = Math.max(...[0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map(step));
    expect(step(0)).toBeLessThan(fastest / 10);
    expect(step(0.99)).toBeLessThan(fastest / 10);
  });
});

describe("createTour", () => {
  const FRAME = 1 / 60;
  const run = (tour: ReturnType<typeof createTour>, seconds: number) => {
    const eyes = [];
    for (let gone = 0; gone < seconds; gone += FRAME) {
      tour.advance(FRAME);
      eyes.push(tour.shot(16 / 9).eye);
    }
    return eyes;
  };
  const isAt = (tour: ReturnType<typeof createTour>, view: ViewName) =>
    tour.shot(16 / 9).eye.distanceTo(restingShot(view, 16 / 9).eye) < 1e-6;

  it("serves only the latest wish, after the running glide", () => {
    const tour = createTour("cafe", { reducedMotion: false });
    tour.show("workshop");
    run(tour, 1);
    tour.show("pond");
    tour.show("bookshop");
    const eyes = run(tour, 12);
    const passes = (view: ViewName) =>
      eyes.some((eye) => eye.distanceTo(restingShot(view, 16 / 9).eye) < 1e-6);
    expect(passes("workshop")).toBe(true);
    expect(passes("pond")).toBe(false);
    expect(isAt(tour, "bookshop")).toBe(true);
  });

  it("stays when the view is already shown or already the goal", () => {
    const tour = createTour("cafe", { reducedMotion: false });
    tour.show("cafe");
    run(tour, 1);
    expect(isAt(tour, "cafe")).toBe(true);
    tour.show("workshop");
    run(tour, 1);
    tour.show("pond");
    tour.show("workshop");
    run(tour, 12);
    expect(isAt(tour, "workshop")).toBe(true);
  });

  it("rests on the wide view, then goes to the cafe", () => {
    const tour = createTour("wide", { opening: "cafe", reducedMotion: false });
    run(tour, 2.4);
    expect(isAt(tour, "wide")).toBe(true);
    run(tour, 5);
    expect(isAt(tour, "cafe")).toBe(false);
    run(tour, 1.5);
    expect(isAt(tour, "cafe")).toBe(true);
  });

  it("opens toward another view when one is wished for in time", () => {
    const tour = createTour("wide", { opening: "cafe", reducedMotion: false });
    run(tour, 1);
    tour.show("pond");
    run(tour, 8);
    expect(isAt(tour, "pond")).toBe(true);
  });

  it("only cuts with reduced motion, while the picture is gone", () => {
    const tour = createTour("wide", { opening: "cafe", reducedMotion: true });
    const resting = [
      restingShot("wide", 16 / 9).eye,
      restingShot("cafe", 16 / 9).eye,
    ];
    let wasLeaving = false;
    let last = tour.shot(16 / 9).eye;
    for (let gone = 0; gone < 4; gone += FRAME) {
      tour.advance(FRAME);
      const { eye } = tour.shot(16 / 9);
      expect(resting.some((place) => place.distanceTo(eye) < 1e-6)).toBe(true);
      if (eye.distanceTo(last) > 1) expect(wasLeaving).toBe(true);
      last = eye;
      wasLeaving = tour.leaving();
    }
    expect(isAt(tour, "cafe")).toBe(true);
    expect(tour.leaving()).toBe(false);
  });

  it("leans toward the pointer at rest, not on the way", () => {
    const tour = createTour("cafe", { reducedMotion: false });
    expect(tour.lean()).toBe(1);
    tour.show("wide");
    run(tour, 2);
    expect(tour.lean()).toBe(0);
    run(tour, 5);
    expect(tour.lean()).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import { pointOn, travel } from "./route";

const corner = [
  [0, 0],
  [10, 0],
  [10, 30],
] as const;

describe("pointOn", () => {
  it("measures the way by length, not by pieces", () => {
    expect(pointOn(corner, 0)).toEqual({ x: 0, y: 0 });
    expect(pointOn(corner, 0.25)).toEqual({ x: 10, y: 0 });
    expect(pointOn(corner, 0.5)).toEqual({ x: 10, y: 10 });
    expect(pointOn(corner, 1)).toEqual({ x: 10, y: 30 });
  });
});

describe("travel", () => {
  const legs = [
    { at: 1, seconds: 2, route: corner, scale: 0.5 },
    { at: 5, seconds: 1, route: [[10, 30] as const, [0, 30] as const] },
  ];

  it("waits at the start, between two legs and at the end", () => {
    expect(travel(legs, 0)).toEqual({ x: 0, y: 0, scale: 1 });
    expect(travel(legs, 4)).toEqual({ x: 10, y: 30, scale: 0.5 });
    expect(travel(legs, 9)).toEqual({ x: 0, y: 30, scale: 0.5 });
  });
});

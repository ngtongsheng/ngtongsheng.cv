import { expect, it } from "vitest";
import { wideFrames } from "./one-proxy.beats";

it("has its camera frames in the order of the script", () => {
  const times = wideFrames.map((frame) => frame.at);
  expect(times).toEqual(times.toSorted((a, b) => a - b));
});

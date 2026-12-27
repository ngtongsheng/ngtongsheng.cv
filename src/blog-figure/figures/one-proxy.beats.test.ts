import { expect, it } from "vitest";
import { wideFrames } from "./one-proxy.beats";
import { narrowFrames } from "./one-proxy.narrow";

it.each([wideFrames, narrowFrames])("has its camera frames in the order of the script", (...frames) => {
  const times = frames.map((frame) => frame.at);
  expect(times).toEqual(times.toSorted((a, b) => a - b));
});

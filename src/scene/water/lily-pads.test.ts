import { describe, expect, it } from "vitest";
import { padLayers } from "./lily-pads";

const pad = (x: number, z = 0) => ({ x, z, radius: 0.5 });

describe("padLayers", () => {
  it("leaves pads that lie apart on the water", () => {
    expect(padLayers([pad(0), pad(2), pad(4)])).toEqual([0, 0, 0]);
  });

  it("puts overlapping pads on different layers, as low as it can", () => {
    expect(padLayers([pad(0), pad(0.8), pad(1.6)])).toEqual([0, 1, 0]);
    expect(padLayers([pad(0), pad(0.5), pad(0.2, 0.3)])).toEqual([0, 1, 2]);
  });
});

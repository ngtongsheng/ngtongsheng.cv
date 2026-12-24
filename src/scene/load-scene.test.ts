import { describe, expect, it } from "vitest";
import day from "../../public/scene/corner/day.json" with { type: "json" };
import night from "../../public/scene/corner/night.json" with { type: "json" };
import { lookForHour, parseManifest } from "./load-scene";

describe("parseManifest", () => {
  it("accepts the exported day and night manifests", () => {
    expect(parseManifest(day).look).toBe("day");
    expect(parseManifest(night).look).toBe("night");
  });

  it("refuses a manifest with a missing file", () => {
    const { tone: _, ...files } = day.files;
    expect(() => parseManifest({ ...day, files })).toThrow();
  });

  it("refuses a file name that leaves the scene folder", () => {
    const files = {
      ...day.files,
      model: { file: "../../api/session", bytes: 1 },
    };
    expect(() => parseManifest({ ...day, files })).toThrow();
  });
});

describe("lookForHour", () => {
  it.each([
    [13, "day"],
    [7, "day"],
    [16.9, "day"],
    [18, "night"],
    [22, "night"],
    [3, "night"],
  ] as const)("hour %d uses the %s set", (hour, look) => {
    expect(lookForHour(hour)).toBe(look);
  });
});

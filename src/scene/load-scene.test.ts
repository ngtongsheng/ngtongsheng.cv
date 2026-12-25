import { afterEach, describe, expect, it, vi } from "vitest";
import day from "../../public/scene/corner/day.json" with { type: "json" };
import night from "../../public/scene/corner/night.json" with { type: "json" };
import land from "../../public/scene/land/day.json" with { type: "json" };
import { loadSet, lookForHour, parseManifest } from "./load-scene";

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
    [5.5, "dawn"],
    [8, "dawn"],
    [8.5, "day"],
    [16.9, "day"],
    [17.1, "dusk"],
    [20, "dusk"],
    [21, "night"],
    [3, "night"],
  ] as const)("hour %d uses the %s set", (hour, look) => {
    expect(lookForHour(hour)).toBe(look);
  });
});

describe("loadSet", () => {
  const answer = (response: Response) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response),
    );
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives nothing for a set that has not been made", async () => {
    answer(new Response("Not found", { status: 404 }));
    await expect(loadSet("shops", "day", "desktop")).resolves.toBeNull();
  });

  it("fails when the server cannot answer", async () => {
    answer(new Response("Oops", { status: 500 }));
    await expect(loadSet("shops", "day", "desktop")).rejects.toThrow("500");
  });

  it.each([
    ["desktop", land.files],
    ["phone", land.phone],
  ] as const)("fetches the pictures for a %s", async (kind, pictures) => {
    const fetched: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) => {
        fetched.push(path);
        return path.endsWith(".json")
          ? Response.json(land)
          : new Response("Not found", { status: 404 });
      }),
    );
    await expect(loadSet("land", "day", kind)).rejects.toThrow("404");
    expect(fetched).toContain(`/scene/land/${pictures.solid.file}`);
    expect(fetched).toContain(`/scene/land/${pictures.ground.file}`);
  });

  it("fails on a manifest that names no model", async () => {
    answer(Response.json({ ...day, files: {} }));
    await expect(loadSet("shops", "day", "desktop")).rejects.toThrow("model");
  });
});

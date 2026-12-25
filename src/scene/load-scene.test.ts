import { afterEach, describe, expect, it, vi } from "vitest";
import day from "../../public/scene/corner/day.json" with { type: "json" };
import night from "../../public/scene/corner/night.json" with { type: "json" };
import land from "../../public/scene/land/day.json" with { type: "json" };
import { filesFor, loadSet, lookForHour, parseManifest } from "./load-scene";

const entry = (file: string) => ({ file, bytes: 1 });
/** The land with its pictures in three sizes. */
const threeSizes = {
  ...land,
  files: {
    ...land.files,
    solid: entry("solid-half.avif"),
    ground: entry("ground-half.avif"),
  },
  sharp: { solid: entry("solid.avif"), ground: entry("ground.avif") },
  phone: {
    solid: entry("solid-quarter.avif"),
    ground: entry("ground-quarter.avif"),
    sharp: {
      solid: entry("solid-half.avif"),
      ground: entry("ground-half.avif"),
    },
  },
};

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

describe("filesFor", () => {
  it.each([
    ["desktop", "solid-half.avif", "/x/solid.avif"],
    ["phone", "solid-quarter.avif", "/x/solid-half.avif"],
  ] as const)(
    "gives a %s a soft picture first and one twice as wide for later",
    (kind, first, later) => {
      const { files, sharp } = filesFor(threeSizes, kind, "/x/");
      expect(files.solid.file).toBe(first);
      expect(files.model).toBe(land.files.model);
      expect(sharp.solid).toBe(later);
    },
  );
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
    ["desktop", "half"],
    ["phone", "quarter"],
  ] as const)("fetches only the soft pictures for a %s", async (kind, size) => {
    const fetched: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) => {
        fetched.push(path);
        return path.endsWith(".json")
          ? Response.json(threeSizes)
          : new Response("Not found", { status: 404 });
      }),
    );
    await expect(loadSet("land", "day", kind)).rejects.toThrow("404");
    expect(fetched.filter((path) => path.endsWith(".avif"))).toEqual([
      `/scene/land/solid-${size}.avif`,
      `/scene/land/ground-${size}.avif`,
    ]);
  });

  it("fails on a manifest that names no model", async () => {
    answer(Response.json({ ...day, files: {} }));
    await expect(loadSet("shops", "day", "desktop")).rejects.toThrow("model");
  });
});

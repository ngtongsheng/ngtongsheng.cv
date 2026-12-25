import { afterEach, describe, expect, it, vi } from "vitest";
import sky from "../../../public/scene/sky/sky.json";
import { loadSky, parseSky } from "./load-sky";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseSky", () => {
  it("accepts the exported manifest", () => {
    const { files } = parseSky(sky);
    for (const { bytes } of Object.values(files))
      expect(bytes).toBeGreaterThan(0);
  });

  it.each([
    ["no clouds file", { ...sky, files: { ...sky.files, clouds: undefined } }],
    [
      "a file outside the folder",
      {
        ...sky,
        files: { ...sky.files, clouds: { file: "../corner/a.avif", bytes: 1 } },
      },
    ],
    ["no rows", { ...sky, clouds: undefined }],
    ["a shape without a row", { ...sky, clouds: { rows: { heap: 0 } } }],
    ["no water file", { ...sky, files: { ...sky.files, water: undefined } }],
    [
      "water without its depth",
      { ...sky, water: { lantern: sky.water.lantern } },
    ],
    ["no falls file", { ...sky, files: { ...sky.files, falls: undefined } }],
    ["a fall without its end", { ...sky, falls: { pond: sky.falls.pond } }],
  ])("refuses %s", (_, broken) => {
    expect(() => parseSky(broken)).toThrow();
  });
});

describe("loadSky", () => {
  it.each([
    ["missing", () => new Response(null, { status: 404 })],
    ["broken", () => Response.json({ files: {} })],
  ])(
    "logs a %s manifest and goes on without clouds and water",
    async (_, answer) => {
      vi.stubGlobal("fetch", async () => answer());
      const error = vi.spyOn(console, "error").mockReturnValue();
      expect(await loadSky()).toBeNull();
      expect(error).toHaveBeenCalledOnce();
    },
  );
});

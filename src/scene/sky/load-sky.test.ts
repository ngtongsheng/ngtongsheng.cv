import { afterEach, describe, expect, it, vi } from "vitest";
import sky from "../../../public/scene/sky/sky.json";
import { loadSky, parseSky } from "./load-sky";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseSky", () => {
  it("accepts the exported manifest", () => {
    expect(parseSky(sky).files.clouds.bytes).toBeGreaterThan(0);
  });

  it.each([
    ["no clouds file", { ...sky, files: {} }],
    [
      "a file outside the folder",
      { ...sky, files: { clouds: { file: "../corner/a.avif", bytes: 1 } } },
    ],
    ["no rows", { files: sky.files }],
    ["a shape without a row", { ...sky, clouds: { rows: { heap: 0 } } }],
  ])("refuses %s", (_, broken) => {
    expect(() => parseSky(broken)).toThrow();
  });
});

describe("loadSky", () => {
  it.each([
    ["missing", () => new Response(null, { status: 404 })],
    ["broken", () => Response.json({ files: {} })],
  ])("logs a %s manifest and goes on without clouds", async (_, answer) => {
    vi.stubGlobal("fetch", async () => answer());
    const error = vi.spyOn(console, "error").mockReturnValue();
    expect(await loadSky()).toBeNull();
    expect(error).toHaveBeenCalledOnce();
  });
});

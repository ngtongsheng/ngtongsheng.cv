import { readFile } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import characters from "../../../public/scene/characters/characters.json" with {
  type: "json",
};
import day from "../../../public/scene/corner/day.json" with { type: "json" };
import { parseManifest } from "../load-scene";
import castList from "./cast.json" with { type: "json" };
import {
  loadCast,
  parseCast,
  parseCharacters,
  parseSeats,
} from "./load-characters";

const look = parseManifest(day);
const everySeat = Object.fromEntries(
  castList.people.map(({ seat }, i) => [seat, { at: [i, 0, 0], turn: 0 }]),
);

/** Serves the real exported files, apart from the layout and anything `broken` replaces. */
function serve(seats: object, broken: Record<string, Response> = {}) {
  vi.stubGlobal("fetch", async (path: string) => {
    if (path.endsWith("layout.json")) return Response.json({ seats });
    const name = path.slice(path.lastIndexOf("/") + 1);
    return broken[name] ?? new Response(await readFile(`public${path}`));
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parsing", () => {
  it("accepts the exported manifest and the cast", () => {
    expect(parseCharacters(characters).files.people.bytes).toBeGreaterThan(0);
    expect(parseCast(castList).people.map(({ name }) => name)).toEqual([
      "barista",
      "reader",
      "friend",
      "camper",
      "painter",
      "gardener",
    ]);
  });

  it("refuses a file outside the folder, an unknown pose and a seat without a place", () => {
    const people = { file: "../corner/model.glb", bytes: 1 };
    expect(() => parseCharacters({ files: { people } })).toThrow();
    const [first] = castList.people;
    expect(() =>
      parseCast({ people: [{ ...first, pose: "flying" }] }),
    ).toThrow();
    expect(() => parseSeats({ seats: { easel: { turn: 0 } } })).toThrow();
  });
});

describe("loadCast", () => {
  it("finds every part the cast names and draws shared parts once", async () => {
    serve(everySeat);
    const cast = await loadCast(look);
    const names = cast?.group.children.map(({ name }) => name) ?? [];
    expect(names).toContain("blob-shadows");
    expect(names.length).toBeLessThanOrEqual(20);
    cast?.update(3);
  });

  it("leaves out people whose seat the layout does not have", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue();
    serve({ "cafe-keeper": { at: [0, 0, 0], turn: 0 } });
    const cast = await loadCast(look);
    const names = cast?.group.children.map(({ name }) => name) ?? [];
    expect(names).toContain("apron");
    expect(names).not.toContain("seated-shirt");
    serve({});
    expect(await loadCast(look)).toBeNull();
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", new Response(null, { status: 404 })],
    ["broken", new Response("not a model")],
  ])("logs a %s file and goes on without characters", async (_, response) => {
    const error = vi.spyOn(console, "error").mockReturnValue();
    serve(everySeat, { [characters.files.people.file]: response });
    expect(await loadCast(look)).toBeNull();
    expect(error).toHaveBeenCalledOnce();
  });
});

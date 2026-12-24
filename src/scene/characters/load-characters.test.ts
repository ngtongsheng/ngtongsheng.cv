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
  [...castList.people, ...castList.cats, ...castList.sheep].map(
    ({ seat }, i) => [seat, { at: [i, 0, 0], turn: 0 }],
  ),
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

describe("the island's animals", () => {
  it("has twelve cats at their places, two on a walk and six sheep", () => {
    const { cats, strolls, sheep } = parseCast(castList);
    expect(cats).toHaveLength(12);
    expect(strolls).toHaveLength(2);
    expect(sheep).toHaveLength(6);
    expect(new Set([...cats, ...sheep].map(({ seat }) => seat)).size).toBe(18);
  });

  it("finds every one of them a place in the island's layout", async () => {
    const seats = parseSeats(
      JSON.parse(await readFile("public/scene/land/layout.json", "utf8")),
    );
    const { cats, sheep } = parseCast(castList);
    for (const { seat } of [...cats, ...sheep])
      expect(seats.has(seat), seat).toBe(true);
  });
});

describe("loadCast", () => {
  const namesIn = async () => {
    const cast = await loadCast(look);
    cast?.update(3);
    return cast?.group.children.map(({ name }) => name) ?? [];
  };

  it("finds every part the cast names and draws shared parts once", async () => {
    serve(everySeat);
    const names = await namesIn();
    for (const part of ["apron", "cat-sit", "cat-walk", "sheep-body"])
      expect(names).toContain(part);
    // Every name is one draw call, apart from a part with two surfaces.
    const animals = names.filter((name) => /^(cat|sheep)-/.test(name));
    expect(animals.length).toBeLessThanOrEqual(19);
  });

  it("leaves out whoever has no seat in the layout", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue();
    serve({ "cafe-keeper": { at: [0, 0, 0], turn: 0 } });
    const names = await namesIn();
    expect(names).toContain("apron");
    expect(names).not.toContain("seated-shirt");
    // Only the two on a walk need no seat.
    expect(names).not.toContain("cat-sit");
    expect(names).not.toContain("sheep-body");
    expect(names).toContain("cat-walk");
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

import { readFile } from "node:fs/promises";
import { InstancedMesh } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import characters from "../../../public/scene/characters/characters.json" with {
  type: "json",
};
import day from "../../../public/scene/corner/day.json" with { type: "json" };
import night from "../../../public/scene/corner/night.json" with {
  type: "json",
};
import { type LookName, parseManifest } from "../load-scene";
import castList from "./cast.json" with { type: "json" };
import {
  loadCast,
  parseCast,
  parseCharacters,
  parseLayout,
} from "./load-characters";

const look = parseManifest(day);
const everySeat = Object.fromEntries(
  [...castList.people, ...castList.cats, ...castList.sheep].map(
    ({ seat }, i) => [seat, { at: [i, 0, 0], turn: 0 }],
  ),
);

const water = { pond: { at: [25, 0, 26], radius: 4 } };
const everywhere = { seats: everySeat, water };

/** Serves the real exported files, apart from anything `broken` replaces. */
function serve(broken: Record<string, Response> = {}) {
  vi.stubGlobal("fetch", async (path: string) => {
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
    expect(() => parseLayout({ seats: { easel: { turn: 0 } } })).toThrow();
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
    const { seats, pond } = parseLayout(
      JSON.parse(await readFile("public/scene/land/layout.json", "utf8")),
    );
    expect(pond?.radius).toBeGreaterThan(0);
    const { cats, sheep } = parseCast(castList);
    for (const { seat } of [...cats, ...sheep])
      expect(seats.has(seat), seat).toBe(true);
  });
});

describe("what flies and swims", () => {
  const drawn = async (name: LookName) => {
    serve();
    const cast = await loadCast(
      { ...parseManifest(name === "night" ? night : day), look: name },
      undefined,
      everywhere,
    );
    cast?.update(3);
    return new Map(
      cast?.group.children.map((child) => [
        child.name,
        child instanceof InstancedMesh ? child.count : 1,
      ]),
    );
  };

  it("has three ducks, one fish, nine birds, twenty butterflies and one drone", async () => {
    const counts = await drawn("day");
    expect(counts.get("duck")).toBe(3);
    expect(counts.get("fish")).toBe(1);
    expect(counts.get("bird-body")).toBe(9);
    expect(counts.get("bird-wing")).toBe(18);
    expect(counts.get("butterfly-body")).toBe(20);
    expect(counts.get("butterfly-wing")).toBe(40);
    expect(counts.get("drone-shell")).toBe(1);
    expect(counts.get("drone-rotor")).toBe(4);
  });

  it.each(["dusk", "night"] as const)(
    "lets the butterflies rest and lights the drone at %s",
    async (look) => {
      const counts = await drawn(look);
      expect(counts.has("butterfly-wing")).toBe(false);
      expect(counts.has("drone-halo")).toBe(true);
      expect(counts.get("bird-body")).toBe(9);
    },
  );

  it("wakes the butterflies at dawn", async () => {
    const counts = await drawn("dawn");
    expect(counts.get("butterfly-wing")).toBe(40);
    expect(counts.has("drone-halo")).toBe(false);
  });
});

describe("loadCast", () => {
  const namesIn = async (places: object) => {
    const cast = await loadCast(look, undefined, places);
    cast?.update(3);
    return cast?.group.children.map(({ name }) => name) ?? [];
  };

  it("finds every part the cast names and draws shared parts once", async () => {
    serve();
    const names = await namesIn(everywhere);
    for (const part of ["apron", "cat-sit", "cat-walk", "sheep-body"])
      expect(names).toContain(part);
    // Every name is one draw call, apart from a part with two surfaces.
    const animals = names.filter((name) => /^(cat|sheep)-/.test(name));
    expect(animals.length).toBeLessThanOrEqual(19);
  });

  it("leaves out whoever has no seat in the layout", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue();
    serve();
    const seats = { "cafe-keeper": { at: [0, 0, 0], turn: 0 } };
    const names = await namesIn({ seats, water });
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
    serve({ [characters.files.people.file]: response });
    expect(await loadCast(look)).toBeNull();
    expect(error).toHaveBeenCalledOnce();
  });
});

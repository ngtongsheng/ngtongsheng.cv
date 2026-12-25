/** Fetches the characters and who sits where. art/README.md, "Characters", describes the files. */
import { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";
import { fileSchema, gunzipped, type Manifest } from "../load-scene";
import { createAnimals } from "./animals";
import { type Cast, createCast } from "./cast";
import castList from "./cast.json" with { type: "json" };
import { createFlyers } from "./flyers";
import { lookHabits } from "./look-habits";
import { moonlit } from "./moonlight";
import { createPondLife } from "./pond-life";

const FOLDER = "/scene/characters/";
/** Written by art/land/layout.py: where everything on the island stands. */
export const LAYOUT = "/scene/land/layout.json";

const manifestSchema = z.object({
  files: z.object({
    people: fileSchema,
    animals: fileSchema,
    "air-and-water": fileSchema,
  }),
});

const colour = z.string().regex(/^#[\da-f]{6}$/);
const personSchema = z.object({
  name: z.string(),
  seat: z.string(),
  pose: z.enum(["seated", "standing"]),
  shirt: colour,
  hair: z.object({ shape: z.enum(["short", "bob", "bun"]), colour }),
  extras: z.array(
    z.object({
      part: z.string(),
      at: z.enum(["head", "hands", "right-hand"]).optional(),
      colour: colour.optional(),
    }),
  ),
  shelter: z
    .object({
      shadeFrom: z.number().nonnegative(),
      sky: z.number().min(0).max(1),
      glow: z.number().min(0).max(1),
    })
    .optional(),
});
const catSchema = z.object({
  seat: z.string(),
  pose: z.enum(["sit", "nap"]),
  coat: colour,
  size: z.number().positive().optional(),
  /** Extra spin on top of the seat's own, for a cat that would lie badly as the seat faces. */
  turn: z.number().optional(),
  /** How far a sleeping cat has its head turned, positive to its left. */
  look: z.number().optional(),
  /** What the seat lies on, when it is not level: `down` is the turn that faces downhill, `lift` off the surface. */
  slope: z
    .object({ down: z.number(), angle: z.number(), lift: z.number() })
    .optional(),
});
const point = z.tuple([z.number(), z.number(), z.number()]);
const strollSchema = z.object({
  name: z.string(),
  coat: colour,
  /** Metres per second. */
  speed: z.number().positive(),
  /** Metres between two sits, and seconds one lasts, with sitting down and getting up. */
  walk: z.number().positive(),
  rest: z.number().min(2),
  path: z.array(point).min(4),
});
const sheepSchema = z.object({
  seat: z.string(),
  size: z.number().positive(),
  /** Radius of the circle it shuffles round, positive to the left, and metres round it where it starts. */
  roam: z.number().refine((radius) => radius !== 0),
  start: z.number().nonnegative(),
  /** Extra spin on top of the seat's own, to lay the circle away from a neighbour. */
  turn: z.number().optional(),
});
/** Metres right of the pond's middle and toward the front of the island. */
const offset = z.tuple([z.number(), z.number()]);
const pondSchema = z.object({
  /** Puts the pond's animals somewhere else than the layout's pond, to look at them. */
  at: point.optional(),
  ducks: z.object({
    count: z.number().int().positive(),
    speed: z.number().positive(),
    loop: z.array(offset).min(4),
  }),
  fish: z.object({ from: offset, to: offset, height: z.number().positive() }),
});
/** What a flight stays above: at least `height` while within `radius` of `at`, seen from above. */
const clearSchema = z.object({
  name: z.string(),
  at: z.tuple([z.number(), z.number()]),
  radius: z.number().positive(),
  height: z.number(),
});
const flightSchema = z.object({
  speed: z.number().positive(),
  path: z.array(point).min(4),
  clear: z.array(clearSchema).min(1),
});
const butterflySchema = z.object({
  colours: z.array(colour).min(1),
  haunts: z
    .array(z.object({ at: point, count: z.number().int().positive() }))
    .min(1),
});
const castSchema = z.object({
  people: z.array(personSchema),
  cats: z.array(catSchema),
  strolls: z.array(strollSchema),
  sheep: z.array(sheepSchema),
  pond: pondSchema,
  birds: flightSchema.extend({ count: z.number().int().positive() }),
  drone: flightSchema,
  butterflies: butterflySchema,
});

/** `at` is the floor between the feet, or the top of a seat 0.46 high. A turn of 0 faces +Z. */
const seatSchema = z.object({
  at: z.tuple([z.number(), z.number(), z.number()]),
  turn: z.number(),
});
const layoutSchema = z.object({
  seats: z.record(z.string(), seatSchema),
  /** `at` is the middle of the water's surface. */
  water: z
    .object({
      pond: z.object({ at: point, radius: z.number().positive() }),
    })
    .optional(),
});

export type CastList = z.infer<typeof castSchema>;
export type Person = z.infer<typeof personSchema>;
export type CatSpot = z.infer<typeof catSchema>;
export type Stroll = z.infer<typeof strollSchema>;
export type SheepSpot = z.infer<typeof sheepSchema>;
export type Seat = z.infer<typeof seatSchema>;
export type Pond = NonNullable<z.infer<typeof layoutSchema>["water"]>["pond"];

export function parseCharacters(json: unknown) {
  return manifestSchema.parse(json);
}

export function parseCast(json: unknown) {
  return castSchema.parse(json);
}

export function parseLayout(json: unknown) {
  const { seats, water } = layoutSchema.parse(json);
  return { seats: new Map(Object.entries(seats)), pond: water?.pond };
}

async function get(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(path, { signal: signal ?? null });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}

/** Null when a file is missing or broken: the scene goes on without the characters. */
export async function loadCast(
  look: Pick<Manifest, "look" | "shadow" | "glows">,
  signal?: AbortSignal,
): Promise<Cast | null> {
  try {
    const list = parseCast(castList);
    const [manifest, { seats, pond }] = await Promise.all([
      get(`${FOLDER}characters.json`, signal)
        .then((response) => response.json())
        .then(parseCharacters),
      get(LAYOUT, signal)
        .then((response) => response.json())
        .then(parseLayout),
    ]);
    const model = async ({ file }: { file: string }) => {
      const packed = await get(FOLDER + file, signal);
      const bytes = await gunzipped(packed);
      return (await new GLTFLoader().parseAsync(bytes, FOLDER)).scene;
    };
    const [people, animals, airAndWater] = await Promise.all([
      model(manifest.files.people),
      model(manifest.files.animals),
      model(manifest.files["air-and-water"]),
    ]);
    const { at } = list.pond;
    const joined = together(
      createCast(people, list.people, seats, look),
      createAnimals(animals, list, seats, look),
      createFlyers(airAndWater, list, look),
      // Without a pond in the layout there is nowhere to swim.
      pond
        ? createPondLife(
            airAndWater,
            list.pond,
            at ? { ...pond, at } : pond,
            look,
          )
        : null,
    );
    if (joined && lookHabits[look.look].moonlit) moonlit(joined.group);
    return joined;
  } catch (error) {
    if (!signal?.aborted)
      console.error("The characters could not join the scene", error);
    return null;
  }
}

/** One group that moves them all. */
function together(...casts: (Cast | null)[]): Cast | null {
  const present = casts.filter((cast) => cast !== null);
  if (present.length === 0) return null;
  const group = new Group();
  group.name = "cast";
  for (const cast of present) group.add(...cast.group.children);
  return {
    group,
    update(time) {
      for (const cast of present) cast.update(time);
    },
  };
}

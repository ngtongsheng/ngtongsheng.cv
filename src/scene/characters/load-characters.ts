/** Fetches the characters and who sits where. art/README.md, "Characters", describes the files. */
import { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";
import { fileSchema, gunzipped, type Manifest } from "../load-scene";
import { createAnimals } from "./animals";
import { type Cast, createCast } from "./cast";
import castList from "./cast.json" with { type: "json" };

const FOLDER = "/scene/characters/";
/** Written by art/land/layout.py: where everything on the island stands. */
export const LAYOUT = "/scene/land/layout.json";

const manifestSchema = z.object({
  files: z.object({ people: fileSchema, animals: fileSchema }),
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
});
const castSchema = z.object({
  people: z.array(personSchema),
  cats: z.array(catSchema),
  strolls: z.array(strollSchema),
  sheep: z.array(sheepSchema),
});

/** `at` is the floor between the feet, or the top of a seat 0.46 high. A turn of 0 faces +Z. */
const seatSchema = z.object({
  at: z.tuple([z.number(), z.number(), z.number()]),
  turn: z.number(),
});
const layoutSchema = z.object({ seats: z.record(z.string(), seatSchema) });

export type CastList = z.infer<typeof castSchema>;
export type Person = z.infer<typeof personSchema>;
export type CatSpot = z.infer<typeof catSchema>;
export type Stroll = z.infer<typeof strollSchema>;
export type SheepSpot = z.infer<typeof sheepSchema>;
export type Seat = z.infer<typeof seatSchema>;

export function parseCharacters(json: unknown) {
  return manifestSchema.parse(json);
}

export function parseCast(json: unknown) {
  return castSchema.parse(json);
}

export function parseSeats(json: unknown): ReadonlyMap<string, Seat> {
  return new Map(Object.entries(layoutSchema.parse(json).seats));
}

async function get(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(path, { signal: signal ?? null });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}

/** Null when nobody has a place, or when a file is missing or broken: the scene goes on without them. */
export async function loadCast(
  look: Pick<Manifest, "shadow" | "glows">,
  signal?: AbortSignal,
): Promise<Cast | null> {
  try {
    const list = parseCast(castList);
    const [manifest, seats] = await Promise.all([
      get(`${FOLDER}characters.json`, signal)
        .then((response) => response.json())
        .then(parseCharacters),
      get(LAYOUT, signal)
        .then((response) => response.json())
        .then(parseSeats),
    ]);
    const model = async ({ file }: { file: string }) => {
      const packed = await get(FOLDER + file, signal);
      const bytes = await gunzipped(packed);
      return (await new GLTFLoader().parseAsync(bytes, FOLDER)).scene;
    };
    const [people, animals] = await Promise.all([
      model(manifest.files.people),
      model(manifest.files.animals),
    ]);
    return together(
      createCast(people, list.people, seats, look),
      createAnimals(animals, list, seats, look),
    );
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

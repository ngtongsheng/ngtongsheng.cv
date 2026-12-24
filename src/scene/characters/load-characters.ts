/** Fetches the villagers and who sits where. art/README.md, "Characters", describes the files. */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";
import { fileSchema, gunzipped, type Manifest } from "../load-scene";
import { type Cast, createCast } from "./cast";
import castList from "./cast.json" with { type: "json" };

const FOLDER = "/scene/characters/";
/** Written by art/land/layout.py: where everything on the island stands. */
export const LAYOUT = "/scene/land/layout.json";

const manifestSchema = z.object({
  files: z.object({ people: fileSchema }),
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
const castSchema = z.object({ people: z.array(personSchema) });

/** `at` is the floor between the feet, or the top of a seat 0.46 high. A turn of 0 faces +Z. */
const seatSchema = z.object({
  at: z.tuple([z.number(), z.number(), z.number()]),
  turn: z.number(),
});
const layoutSchema = z.object({ seats: z.record(z.string(), seatSchema) });

export type Person = z.infer<typeof personSchema>;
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

/** Null when nobody has a seat, or when a file is missing or broken: the scene goes on without them. */
export async function loadCast(
  look: Pick<Manifest, "shadow" | "glows">,
  signal?: AbortSignal,
): Promise<Cast | null> {
  try {
    const { people } = parseCast(castList);
    const [manifest, seats] = await Promise.all([
      get(`${FOLDER}characters.json`, signal)
        .then((response) => response.json())
        .then(parseCharacters),
      get(LAYOUT, signal)
        .then((response) => response.json())
        .then(parseSeats),
    ]);
    const packed = await get(FOLDER + manifest.files.people.file, signal);
    const model = await new GLTFLoader().parseAsync(
      await gunzipped(packed),
      FOLDER,
    );
    return createCast(model.scene, people, seats, look);
  } catch (error) {
    if (!signal?.aborted)
      console.error("The characters could not join the scene", error);
    return null;
  }
}

/** Fetches one look of the corner and of the sets around it. art/README.md, "Exported files", is the contract. */
import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";
import { phaseFor } from "@/island/time-of-day";

const folderOf = (set: string) => `/scene/${set}/`;
const CORNER = folderOf("corner");

/** The rest of the island (art/budget.json), nearest to the opening view first. */
export const SET_NAMES = [
  "land",
  "landmarks",
  "shops",
  "crafts",
  "yards",
] as const;

export type LookName = "day" | "night";

/** Dawn and dusk get their own sets later; until then they follow the chat box's light or dark theme. */
export function lookForHour(hour: number): LookName {
  const phase = phaseFor(hour);
  return phase === "day" || phase === "dawn" ? "day" : "night";
}

/** One exported file as every manifest lists it. */
export const fileSchema = z.object({
  file: z.string().regex(/^[\w-]+(\.[\w-]+)+$/),
  bytes: z.number().int().positive(),
});
const triple = z.tuple([z.number(), z.number(), z.number()]);
const count = z.number().int().nonnegative();
const tint = z.object({
  node: z.string(),
  offset: count,
  count,
  slotOffset: count.optional(),
  slots: z.number().int().min(1).max(9).optional(),
  slotTop: z.number().positive().optional(),
  /** Copies of something solid: the wind does not move them. */
  still: z.boolean().optional(),
});
const encoding = z.object({
  curve: z.literal("srgb"),
  range: z.number().positive(),
});
const lamp = {
  name: z.string(),
  color: triple,
  castShadow: z.boolean(),
  intensity: z.number().nonnegative(),
};

const manifestSchema = z.object({
  look: z.enum(["day", "night"]),
  files: z.object({
    model: fileSchema,
    solid: fileSchema,
    ground: fileSchema,
    tints: fileSchema,
    movers: fileSchema,
    surroundings: fileSchema,
    tone: fileSchema,
  }),
  encoding,
  tints: z.array(tint),
  tone: z.object({
    size: z.number().int().min(2),
    log2Min: z.number(),
    log2Max: z.number(),
  }),
  glows: z.object({
    "glow-lamp": z.number(),
    "glow-string": z.number(),
    "glow-room": z.number(),
    "glow-headlight": z.number(),
  }),
  sky: z.object({
    stops: z
      .array(z.tuple([z.number(), z.number(), z.number(), z.number()]))
      .min(2)
      .max(8),
    stars: z.boolean(),
  }),
  lights: z.array(
    z.discriminatedUnion("type", [
      z.object({
        ...lamp,
        type: z.literal("directional"),
        direction: triple,
      }),
      z.object({ ...lamp, type: z.literal("point"), position: triple }),
    ]),
  ),
  shadow: z.object({ light: z.string(), tint: triple }),
});

export type Manifest = z.infer<typeof manifestSchema>;

/** A set brings only what it has; sky, lamps and tone are the corner's. */
const setManifestSchema = z.object({
  look: z.enum(["day", "night"]),
  files: z.object({
    model: fileSchema,
    solid: fileSchema.optional(),
    ground: fileSchema.optional(),
    tints: fileSchema.optional(),
  }),
  encoding,
  tints: z.array(tint),
});

export type SetManifest = z.infer<typeof setManifestSchema>;

export function parseManifest(json: unknown): Manifest {
  return manifestSchema.parse(json);
}

export interface SceneFiles {
  manifest: Manifest;
  model: Group;
  /** Still encoded: the shaders decode them. */
  solid: ImageBitmap;
  ground: ImageBitmap;
  movers: ImageBitmap;
  surroundings: ImageBitmap;
  tone: ImageBitmap;
  tints: Uint8Array;
}

export interface SetFiles {
  manifest: SetManifest;
  model: Group;
  solid: ImageBitmap | null;
  ground: ImageBitmap | null;
  tints: Uint8Array;
}

function answered(response: Response): Response {
  if (!response.ok)
    throw new Error(`Scene file ${response.url} answered ${response.status}`);
  return response;
}

async function get(path: string, signal?: AbortSignal): Promise<Response> {
  return answered(await fetch(path, { signal: signal ?? null }));
}

/** A server that sends the file with Content-Encoding has already unpacked it. */
export async function gunzipped(response: Response): Promise<ArrayBuffer> {
  const raw = await response.arrayBuffer();
  const [first, second] = new Uint8Array(raw, 0, 2);
  if (first !== 0x1f || second !== 0x8b) return raw;
  const unpacked = new Blob([raw])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(unpacked).arrayBuffer();
}

/** The stored bytes reach the shader as they are: no colour profile, no premultiplying. */
async function picture(
  path: string,
  signal?: AbortSignal,
): Promise<ImageBitmap> {
  const blob = await (await get(path, signal)).blob();
  return createImageBitmap(blob, {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
}

async function modelAt(path: string, signal?: AbortSignal): Promise<Group> {
  const glb = await gunzipped(await get(path, signal));
  return (await new GLTFLoader().parseAsync(glb, "")).scene;
}

async function bytesAt(
  path: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  return new Uint8Array(await (await get(path, signal)).arrayBuffer());
}

export async function loadScene(
  look: LookName,
  signal?: AbortSignal,
): Promise<SceneFiles> {
  const manifest = parseManifest(
    await (await get(`${CORNER}${look}.json`, signal)).json(),
  );
  const { files } = manifest;
  const [model, tints, solid, ground, movers, surroundings, tone] =
    await Promise.all([
      modelAt(CORNER + files.model.file, signal),
      bytesAt(CORNER + files.tints.file, signal),
      picture(CORNER + files.solid.file, signal),
      picture(CORNER + files.ground.file, signal),
      picture(CORNER + files.movers.file, signal),
      picture(CORNER + files.surroundings.file, signal),
      picture(CORNER + files.tone.file, signal),
    ]);
  signal?.throwIfAborted();
  return {
    manifest,
    model,
    tints,
    solid,
    ground,
    movers,
    surroundings,
    tone,
  };
}

/** Null when the set has not been made yet. Anything else that goes wrong is an error. */
export async function loadSet(
  name: string,
  look: LookName,
  signal?: AbortSignal,
): Promise<SetFiles | null> {
  const folder = folderOf(name);
  const response = await fetch(`${folder}${look}.json`, {
    signal: signal ?? null,
  });
  if (response.status === 404) return null;
  const manifest = setManifestSchema.parse(await answered(response).json());
  const { files } = manifest;
  const [model, tints, solid, ground] = await Promise.all([
    modelAt(folder + files.model.file, signal),
    files.tints ? bytesAt(folder + files.tints.file, signal) : new Uint8Array(),
    files.solid ? picture(folder + files.solid.file, signal) : null,
    files.ground ? picture(folder + files.ground.file, signal) : null,
  ]);
  signal?.throwIfAborted();
  return { manifest, model, tints, solid, ground };
}

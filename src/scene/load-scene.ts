/** Fetches one look of the corner and of the sets around it. art/README.md, "Exported files", is the contract. */
import type { Group } from "three";
import { z } from "zod";
import type { SceneFileKind } from "./quality";
import { phaseFor } from "./time-of-day";
import { modelIn } from "./unpack-model";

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

const lookSchema = z.enum(["dawn", "day", "dusk", "night"]);

export type LookName = z.infer<typeof lookSchema>;

/** The look changes at the same hours as the chat box. */
export function lookForHour(hour: number): LookName {
  return phaseFor(hour);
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
  /** Copies of something solid. The wind moves them only if wind.ts names them. */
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
  look: lookSchema,
  files: z.object({
    model: fileSchema,
    solid: fileSchema,
    ground: fileSchema,
    tints: fileSchema,
    movers: fileSchema,
    surroundings: fileSchema,
    tone: fileSchema,
  }),
  /** Take the place of the files of the same name on phones. */
  phone: z.object({
    solid: fileSchema,
    ground: fileSchema,
    movers: fileSchema,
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
  look: lookSchema,
  files: z.object({
    model: fileSchema,
    solid: fileSchema.optional(),
    ground: fileSchema.optional(),
    tints: fileSchema.optional(),
  }),
  phone: z.object({
    solid: fileSchema.optional(),
    ground: fileSchema.optional(),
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

/** The stored bytes reach the shader as they are: no colour profile, no premultiplying. */
export async function picture(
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
  return modelIn(await get(path, signal), signal);
}

async function bytesAt(
  path: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  return new Uint8Array(await (await get(path, signal)).arrayBuffer());
}

export async function loadScene(
  look: LookName,
  kind: SceneFileKind,
  signal?: AbortSignal,
): Promise<SceneFiles> {
  const manifest = parseManifest(
    await (await get(`${CORNER}${look}.json`, signal)).json(),
  );
  const files =
    kind === "phone"
      ? { ...manifest.files, ...manifest.phone }
      : manifest.files;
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
  kind: SceneFileKind,
  signal?: AbortSignal,
): Promise<SetFiles | null> {
  const folder = folderOf(name);
  const response = await fetch(`${folder}${look}.json`, {
    signal: signal ?? null,
  });
  if (response.status === 404) return null;
  const manifest = setManifestSchema.parse(await answered(response).json());
  const files =
    kind === "phone"
      ? { ...manifest.files, ...manifest.phone }
      : manifest.files;
  const [model, tints, solid, ground] = await Promise.all([
    modelAt(folder + files.model.file, signal),
    files.tints ? bytesAt(folder + files.tints.file, signal) : new Uint8Array(),
    files.solid ? picture(folder + files.solid.file, signal) : null,
    files.ground ? picture(folder + files.ground.file, signal) : null,
  ]);
  signal?.throwIfAborted();
  return { manifest, model, tints, solid, ground };
}

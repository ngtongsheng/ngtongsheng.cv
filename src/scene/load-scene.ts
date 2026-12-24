/** Fetches one look of the corner. art/README.md, "Exported files", is the contract. */
import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";
import { phaseFor } from "@/island/time-of-day";

const FOLDER = "/scene/corner/";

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
  encoding: z.object({
    curve: z.literal("srgb"),
    range: z.number().positive(),
  }),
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

async function get(name: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(FOLDER + name, { signal: signal ?? null });
  if (!response.ok)
    throw new Error(`Scene file ${name} answered ${response.status}`);
  return response;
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
  name: string,
  signal?: AbortSignal,
): Promise<ImageBitmap> {
  const blob = await (await get(name, signal)).blob();
  return createImageBitmap(blob, {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
}

export async function loadScene(
  look: LookName,
  signal?: AbortSignal,
): Promise<SceneFiles> {
  const manifest = parseManifest(
    await (await get(`${look}.json`, signal)).json(),
  );
  const { files } = manifest;
  const [model, tints, solid, ground, movers, surroundings, tone] =
    await Promise.all([
      get(files.model.file, signal)
        .then(gunzipped)
        .then((glb) => new GLTFLoader().parseAsync(glb, FOLDER)),
      get(files.tints.file, signal)
        .then((response) => response.arrayBuffer())
        .then((buffer) => new Uint8Array(buffer)),
      picture(files.solid.file, signal),
      picture(files.ground.file, signal),
      picture(files.movers.file, signal),
      picture(files.surroundings.file, signal),
      picture(files.tone.file, signal),
    ]);
  signal?.throwIfAborted();
  return {
    manifest,
    model: model.scene,
    tints,
    solid,
    ground,
    movers,
    surroundings,
    tone,
  };
}

/** Fetches the files the sky needs. art/sky/export-sky.py writes them, one set for all looks. */
import { type Group, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";
import { fileSchema, gunzipped, picture } from "../load-scene";

const FOLDER = "/scene/sky/";

const cloudShape = z.enum(["heap", "tower", "bank", "saddle", "slope", "puff"]);

const manifestSchema = z.object({
  files: z.object({
    clouds: fileSchema,
    water: fileSchema,
    ripples: fileSchema,
  }),
  /** The row of each shape in the picture, the top one first. */
  clouds: z.object({
    rows: z.record(cloudShape, z.number().int().nonnegative()),
  }),
  water: z.object({
    /** Metres that a stored 0 stands for, and how many more a stored 1. */
    depth: z.object({ low: z.number(), span: z.number().positive() }),
    /** The lamp over the dock, in browser axes. */
    lantern: z.object({ x: z.number(), y: z.number(), z: z.number() }),
  }),
});

export type CloudShape = z.infer<typeof cloudShape>;

export interface SkyFiles {
  clouds: { sheet: ImageBitmap; rows: Record<CloudShape, number> };
  water: {
    /** One mesh, `water`, for all water that lies flat. */
    surface: Group;
    ripples: ImageBitmap;
    depth: { low: number; span: number };
    lantern: Vector3;
  };
}

export function parseSky(json: unknown) {
  return manifestSchema.parse(json);
}

async function get(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(path, { signal: signal ?? null });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}

/** Null when a file is missing or broken: the scene goes on without what it would have drawn. */
export async function loadSky(signal?: AbortSignal): Promise<SkyFiles | null> {
  try {
    const path = `${FOLDER}sky.json`;
    const response = await get(path, signal);
    const { files, clouds, water } = parseSky(await response.json());
    const [sheet, ripples, model] = await Promise.all([
      picture(FOLDER + files.clouds.file, signal),
      picture(FOLDER + files.ripples.file, signal),
      get(FOLDER + files.water.file, signal).then(gunzipped),
    ]);
    const { scene: surface } = await new GLTFLoader().parseAsync(model, "");
    return {
      clouds: { sheet, rows: clouds.rows },
      water: {
        surface,
        ripples,
        depth: water.depth,
        lantern: new Vector3().copy(water.lantern),
      },
    };
  } catch (error) {
    if (!signal?.aborted)
      console.error("The clouds and the water could not join the scene", error);
    return null;
  }
}

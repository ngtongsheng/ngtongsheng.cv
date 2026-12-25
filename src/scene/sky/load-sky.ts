/** Fetches the files the sky needs. art/sky/export-sky.py writes them, one set for all looks. */
import { type Group, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";
import { fileSchema, gunzipped, picture } from "../load-scene";

const FOLDER = "/scene/sky/";

const cloudShape = z.enum(["heap", "tower", "bank", "saddle", "slope", "puff"]);

const spot = z.object({ x: z.number(), y: z.number(), z: z.number() });
/** Where a fall leaves its channel and where its mist gathers, in browser axes, and half its width at the lip. */
const fallSchema = z.object({
  lip: spot,
  foot: spot,
  half: z.number().positive(),
});

const manifestSchema = z.object({
  files: z.object({
    clouds: fileSchema,
    water: fileSchema,
    ripples: fileSchema,
    falls: fileSchema,
  }),
  /** The row of each shape in the picture, the top one first. */
  clouds: z.object({
    rows: z.record(cloudShape, z.number().int().nonnegative()),
  }),
  water: z.object({
    /** Metres that a stored 0 stands for, and how many more a stored 1. */
    depth: z.object({ low: z.number(), span: z.number().positive() }),
    /** The lamp over the dock, in browser axes. */
    lantern: spot,
  }),
  falls: z.object({ pond: fallSchema, highland: fallSchema }),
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
  falls: {
    /** One mesh, `falls`, for both waterfalls. */
    surface: Group;
    ends: { lip: Vector3; foot: Vector3; half: number }[];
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
    const { files, clouds, water, falls } = parseSky(await response.json());
    const model = async (file: string) => {
      const glb = await get(FOLDER + file, signal).then(gunzipped);
      return (await new GLTFLoader().parseAsync(glb, "")).scene;
    };
    const [sheet, ripples, surface, sheets] = await Promise.all([
      picture(FOLDER + files.clouds.file, signal),
      picture(FOLDER + files.ripples.file, signal),
      model(files.water.file),
      model(files.falls.file),
    ]);
    return {
      clouds: { sheet, rows: clouds.rows },
      water: {
        surface,
        ripples,
        depth: water.depth,
        lantern: new Vector3().copy(water.lantern),
      },
      falls: {
        surface: sheets,
        ends: [falls.pond, falls.highland].map(({ lip, foot, half }) => ({
          lip: new Vector3().copy(lip),
          foot: new Vector3().copy(foot),
          half,
        })),
      },
    };
  } catch (error) {
    if (!signal?.aborted)
      console.error("The clouds and the water could not join the scene", error);
    return null;
  }
}

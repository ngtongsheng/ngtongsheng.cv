/** Fetches the files the sky needs. art/sky/export-sky.py writes them, one set for all looks. */
import { z } from "zod";
import { fileSchema, picture } from "../load-scene";

const FOLDER = "/scene/sky/";

const cloudShape = z.enum(["heap", "tower", "bank", "saddle", "slope", "puff"]);

const manifestSchema = z.object({
  files: z.object({ clouds: fileSchema }),
  /** The row of each shape in the picture, the top one first. */
  clouds: z.object({
    rows: z.record(cloudShape, z.number().int().nonnegative()),
  }),
});

export type CloudShape = z.infer<typeof cloudShape>;

export interface SkyFiles {
  clouds: { sheet: ImageBitmap; rows: Record<CloudShape, number> };
}

export function parseSky(json: unknown) {
  return manifestSchema.parse(json);
}

/** Null when a file is missing or broken: the scene goes on without what it would have drawn. */
export async function loadSky(signal?: AbortSignal): Promise<SkyFiles | null> {
  try {
    const path = `${FOLDER}sky.json`;
    const response = await fetch(path, { signal: signal ?? null });
    if (!response.ok) throw new Error(`${path} answered ${response.status}`);
    const { files, clouds } = parseSky(await response.json());
    const sheet = await picture(FOLDER + files.clouds.file, signal);
    return { clouds: { sheet, rows: clouds.rows } };
  } catch (error) {
    if (!signal?.aborted)
      console.error("The clouds could not join the scene", error);
    return null;
  }
}

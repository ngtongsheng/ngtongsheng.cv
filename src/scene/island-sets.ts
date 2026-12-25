/** One set of the island around the corner: fetched, dressed in its baked light and ready to stand in the scene. */
import { Group, type IUniform, type Texture } from "three";
import { createLampGlows } from "./atmosphere";
import { colourTexture } from "./baked-materials";
import { type LookName, loadSet, type Manifest } from "./load-scene";
import { dressStaticParts, type StaticParts } from "./static-parts";
import { createTurningParts, type TurningParts } from "./turning-parts";
import { stackLilyPads } from "./water/lily-pads";

export interface IslandSet {
  group: Group;
  glows: StaticParts["glows"];
  halo: ReturnType<typeof createLampGlows>;
  turning: TurningParts;
  /** Frees the pictures; geometry and materials go with the rest of the scene. */
  dispose(): void;
}

/** Null when the set has not been made yet. */
export async function buildSet(
  name: string,
  look: LookName,
  glowOf: Manifest["glows"],
  shared: { time: IUniform<number>; viewHeight: IUniform<number> },
  signal?: AbortSignal,
): Promise<IslandSet | null> {
  const files = await loadSet(name, look, signal);
  if (!files) return null;
  const { model, manifest } = files;
  const images = [files.solid, files.ground].filter((image) => image !== null);
  const textures: Texture[] = [];
  const picture = (image: ImageBitmap | null) => {
    if (!image) return null;
    const texture = colourTexture(image);
    textures.push(texture);
    return texture;
  };
  const solid = picture(files.solid);
  const ground = picture(files.ground);
  const { glows } = dressStaticParts(
    model,
    manifest,
    glowOf,
    files.tints,
    { solid, ground },
    shared.time,
  );
  stackLilyPads(model);
  const turning = createTurningParts(
    model,
    solid,
    manifest.encoding.range,
    glowOf,
    shared.time,
  );
  const halo = createLampGlows(model, glowOf, shared.viewHeight);
  return {
    group: new Group().add(model, halo.points),
    glows,
    halo,
    turning,
    dispose() {
      for (const texture of textures) texture.dispose();
      for (const image of images) image.close();
    },
  };
}

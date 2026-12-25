/** One set of the island around the corner: fetched, dressed in its baked light and ready to stand in the scene. */
import { Group, type IUniform } from "three";
import { createLampGlows } from "./atmosphere";
import { colourTexture } from "./baked-materials";
import { type LookName, loadSet, type Manifest } from "./load-scene";
import type { SceneFileKind } from "./quality";
import {
  type PicturedPart,
  picturedPart,
  type SoftPicture,
} from "./sharp-pictures";
import { dressStaticParts, type StaticParts } from "./static-parts";
import { createTurningParts, type TurningParts } from "./turning-parts";

export interface IslandSet {
  group: Group;
  glows: StaticParts["glows"];
  halo: ReturnType<typeof createLampGlows>;
  turning: TurningParts;
  pictured: PicturedPart;
  /** Frees the pictures; geometry and materials go with the rest of the scene. */
  dispose(): void;
}

/** Null when the set has not been made yet. */
export async function buildSet(
  name: string,
  look: LookName,
  kind: SceneFileKind,
  glowOf: Manifest["glows"],
  shared: { time: IUniform<number>; viewHeight: IUniform<number> },
  signal?: AbortSignal,
): Promise<IslandSet | null> {
  const files = await loadSet(name, look, kind, signal);
  if (!files) return null;
  const { model, manifest } = files;
  const solid = files.solid && colourTexture(files.solid);
  const ground = files.ground && colourTexture(files.ground);
  const textures = [solid, ground].filter((texture) => texture !== null);
  const soft: SoftPicture[] = [];
  if (solid && files.sharp.solid)
    soft.push({ texture: solid, sharp: files.sharp.solid });
  if (ground && files.sharp.ground)
    soft.push({ texture: ground, sharp: files.sharp.ground });
  const { glows } = dressStaticParts(
    model,
    manifest,
    glowOf,
    files.tints,
    { solid, ground },
    shared.time,
  );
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
    pictured: picturedPart(model, soft),
    dispose() {
      for (const texture of textures) {
        texture.dispose();
        texture.image.close();
      }
    },
  };
}

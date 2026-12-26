/** The cats and the sheep, out of one file, with one soft patch under each. */
import type { Matrix4, Object3D } from "three";
import type { Manifest } from "../load-scene";
import { nodeNamed } from "../static-parts";
import { createBlobShadows, layPatch, type Patch } from "./blob-shadows";
import type { Visitor } from "./body";
import type { Cast } from "./cast";
import { createSeatedCats } from "./cats";
import { createFlock } from "./flock";
import type { CastList, Seat } from "./load-characters";
import { createSheep } from "./sheep";
import { createStrollers } from "./strolls";

/** Null when there is no animal to show. */
export function createAnimals(
  model: Object3D,
  { cats, strolls, sheep }: Pick<CastList, "cats" | "strolls" | "sheep">,
  seats: ReadonlyMap<string, Seat>,
  look: Pick<Manifest, "shadow">,
): Cast | null {
  const places = new Map<string, Matrix4>();
  const placeNamed = (name: string) => {
    let matrix = places.get(name);
    if (!matrix) {
      const node = nodeNamed(model, name);
      node.updateMatrix();
      matrix = node.matrix;
      places.set(name, matrix);
    }
    return matrix;
  };

  const flock = createFlock(model);
  const seated = createSeatedCats(flock, placeNamed, cats, seats);
  const strollers = createStrollers(flock, placeNamed, strolls);
  const grazing = createSheep(flock, placeNamed, sheep, seats);
  const moving: Patch[] = [...strollers.patches, ...grazing.patches];
  const patches = [...seated.patches, ...moving];
  flock.build();
  if (flock.group.children.length === 0) return null;

  const shadows = createBlobShadows(patches, look.shadow.tint);
  shadows.frustumCulled = false;
  flock.group.add(shadows);

  const bodies = [...seated.bodies, ...strollers.bodies, ...grazing.bodies];
  const update = (
    time: number,
    visitor: Visitor | null = null,
    seconds = 0,
  ) => {
    seated.update(time, visitor, seconds);
    strollers.update(time, visitor);
    grazing.update(time, visitor, seconds);
    for (const [i, patch] of moving.entries())
      layPatch(shadows, seated.patches.length + i, patch);
    shadows.instanceMatrix.needsUpdate = true;
    flock.commit();
  };
  update(0);
  return { group: flock.group, bodies, update };
}

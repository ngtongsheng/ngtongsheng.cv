/** At night the warm live light and the blue of the sky turn white and cream coats pink. */
import { Color, Mesh, MeshStandardMaterial, type Object3D } from "three";

/** Takes some red out of what everything that moves reflects, so white stays white by moon and lamp. */
const MOONLIT = new Color().setRGB(0.78, 0.94, 1);

export function moonlit(...things: Object3D[]): void {
  const materials = new Set<MeshStandardMaterial>();
  for (const thing of things)
    thing.traverse((object) => {
      if (
        object instanceof Mesh &&
        object.material instanceof MeshStandardMaterial
      )
        materials.add(object.material);
    });
  for (const material of materials) material.color.multiply(MOONLIT);
}

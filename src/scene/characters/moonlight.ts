/** At night the warm live light and the blue of the sky turn white and cream coats pink. */
import { Color, Mesh, MeshStandardMaterial, type Object3D } from "three";

/** Takes some red out of what every character reflects, so white stays white in the moonlight. */
const MOONLIT = new Color().setRGB(0.7, 0.93, 0.97);

export function moonlit(cast: Object3D): void {
  const materials = new Set<MeshStandardMaterial>();
  cast.traverse((object) => {
    if (
      object instanceof Mesh &&
      object.material instanceof MeshStandardMaterial
    )
      materials.add(object.material);
  });
  for (const material of materials) material.color.multiply(MOONLIT);
}

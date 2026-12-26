/** The water of the pond and of the two short channels that lead to the falls. */
import {
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Texture,
  type Vector3,
} from "three";
import type { SkyFiles } from "../sky/load-sky";
import type { SkyLook } from "../sky/sky-looks";
import { meshNamed } from "../static-parts";
import { waterMaterial, waterUniforms } from "./water-shader";

/** Lamps along the road that shine on the pond, next to the lantern on its dock. */
const STREET_LAMPS = 2;

/** `sun` is the direction in which the look's sun or moon shines. */
export function createWater(
  { surface, ripples, depth, lantern }: SkyFiles["water"],
  look: SkyLook,
  sun: Vector3,
  streetLamps: readonly Vector3[],
  time: IUniform<number>,
) {
  const texture = new Texture(ripples);
  texture.flipY = false;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  const near = [...streetLamps]
    .sort((a, b) => a.distanceTo(lantern) - b.distanceTo(lantern))
    .slice(0, STREET_LAMPS);
  const mesh = meshNamed(surface, "water");
  const uniforms = waterUniforms(
    look,
    texture,
    { sun, lamps: [lantern, ...near] },
    time,
  );
  mesh.material = waterMaterial(uniforms, depth);
  // Before everything else one can see through: rings, shadows, glass and clouds all lie above it.
  mesh.renderOrder = -2;
  return {
    group: surface,
    /** What the falls need to start as the same water. */
    uniforms,
    /** The picture; geometry and material go with the rest of the scene. */
    dispose() {
      texture.dispose();
      ripples.close();
    },
  };
}

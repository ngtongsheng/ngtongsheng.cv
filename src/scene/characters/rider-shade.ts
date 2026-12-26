/** Takes live sun off the rider where the island stands in its way, and off nobody else. */
import { Mesh, MeshStandardMaterial, type Object3D, ShaderChunk } from "three";
import { THROUGH } from "./sheltered-light";

export interface RiderShade {
  /** How much of the sun reaches him, from 0 to 1. A little always gets through. */
  set(share: number): void;
}

/**
 * Gives him materials of his own, so before anything else is done to them. The sun is the first directional light: three
 * puts the one that casts a shadow first, and by night the moon is the only one.
 */
export function createRiderShade(rider: Object3D): RiderShade {
  const sun = { value: 1 };
  const own = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  rider.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { material } = object;
    if (!(material instanceof MeshStandardMaterial)) return;
    let copy = own.get(material);
    if (!copy) {
      copy = material.clone();
      copy.onBeforeCompile = (shader) => {
        shader.uniforms.riderSun = sun;
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
        uniform float riderSun;`,
          )
          .replace(
            "#include <lights_fragment_begin>",
            ShaderChunk.lights_fragment_begin.replace(
              "getDirectionalLightInfo( directionalLight, directLight );",
              `getDirectionalLightInfo( directionalLight, directLight );
        #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= riderSun;
        #endif`,
            ),
          );
      };
      own.set(material, copy);
    }
    object.material = copy;
  });
  return {
    set(share) {
      sun.value = THROUGH + (1 - THROUGH) * share;
    },
  };
}

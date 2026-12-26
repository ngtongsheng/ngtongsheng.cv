/** Live light does not know what the baked scenery blocks, so each copy says how much of it gets through. */
import {
  InstancedBufferAttribute,
  type InstancedMesh,
  type MeshStandardMaterial,
  ShaderChunk,
} from "three";

export interface Shelter {
  /** Height above the floor where the shade of a roof or awning begins; 0 is all in the shade. */
  shadeFrom: number;
  /** Share of the light from the surroundings. */
  sky: number;
  /** Warm light from windows and small bulbs close by, which are no live lamps; follows the look's window glow. */
  glow: number;
}

/** Higher than anyone. */
export const OPEN: Shelter = { shadeFrom: 100, sky: 1, glow: 0 };
/** Sun that still gets through an awning, and half the width of its soft edge in metres. */
export const THROUGH = 0.12;
const EDGE = 0.07;
const WARM = "vec3(1.0, 0.62, 0.3)";

/** Makes a lit material read the `shelter` of each copy. */
export function sheltered(material: MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 shelter;
        varying vec3 vShelter;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        float above = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y - shelter.w;
        vShelter = vec3(above - shelter.x, shelter.yz);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vShelter;`,
      )
      .replace(
        "#include <lights_fragment_begin>",
        `float shade = mix(1.0, ${THROUGH}, smoothstep(-${EDGE}, ${EDGE}, vShelter.x));
        ${ShaderChunk.lights_fragment_begin.replace(
          "getDirectionalLightInfo( directionalLight, directLight );",
          "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= shade;",
        )}`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        `#include <lights_fragment_maps>
        iblIrradiance = iblIrradiance * vShelter.y + vShelter.z * ${WARM};
        radiance *= vShelter.y;`,
      );
  };
}

/** `floor` is the height of the ground under each copy, `windowGlow` how bright the look's windows are. */
export function giveShelter(
  mesh: InstancedMesh,
  copies: { shelter: Shelter; floor: number }[],
  windowGlow: number,
): void {
  mesh.geometry.setAttribute(
    "shelter",
    new InstancedBufferAttribute(
      Float32Array.from(
        copies.flatMap(({ shelter: { shadeFrom, sky, glow }, floor }) => [
          shadeFrom,
          sky,
          glow * windowGlow,
          floor,
        ]),
      ),
      4,
    ),
  );
}

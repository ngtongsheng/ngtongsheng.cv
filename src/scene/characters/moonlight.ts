/** At night the warm live light and the blue of the sky turn white and cream coats pink. */
import { Color, Mesh, MeshStandardMaterial, type Object3D } from "three";

/** Takes some red out of the white things that move, so white stays white by moon and lamp. */
const MOONLIT = new Color().setRGB(0.74, 0.93, 0.98);
/** Weakest channel over strongest: from the second on a colour is white. Skin and orange fur stay as they are. */
const WHITE = { from: 0.5, to: 0.8 };

function whitened(material: MeshStandardMaterial): void {
  const { onBeforeCompile } = material;
  // Every material gets this same function, so the key has to tell what it wraps.
  const key = `moonlit ${material.customProgramCacheKey()}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile.call(material, shader, renderer);
    shader.uniforms.moonlit = { value: MOONLIT };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 moonlit;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 own = diffuseColor.rgb;
        float whiteness = min(own.r, min(own.g, own.b)) / max(max(own.r, max(own.g, own.b)), 1e-4);
        diffuseColor.rgb *= mix(vec3(1.0), moonlit, smoothstep(${WHITE.from}, ${WHITE.to}, whiteness));`,
      );
  };
}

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
  for (const material of materials) whitened(material);
}

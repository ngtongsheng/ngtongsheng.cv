/**
 * One cat pattern, coloured per copy. The vertex colour is no colour here but (stripe, open, pale): how much of a darker
 * stripe, how much light reaches the spot and how much of the cream patches. art/characters/cat.py writes it.
 */
import { Color, type MeshStandardMaterial } from "three";

const CREAM = "#fff0da";
/** A stripe is the coat times this: darker and warmer. */
const STRIPE = "vec3(0.58, 0.4, 0.38)";

/** Makes a lit material read that pattern; each copy's colour is its coat. */
export function coated(material: MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cream = { value: new Color(CREAM) };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 cream;`,
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        vec3 fur = mix(instanceColor.rgb, instanceColor.rgb * ${STRIPE}, color.r * 0.6);
        vColor.rgb = mix(fur, cream, color.b) * color.g;`,
      );
  };
}

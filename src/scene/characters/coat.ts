/**
 * One pattern, coloured per copy: cats' coats and butterflies' wings. The vertex colour is no colour here but
 * (mark, open, pale): how much of the darker marking, how much light reaches the spot and how much of the cream patches.
 * art/characters/cat.py and butterfly.py write it.
 */
import { Color, type MeshStandardMaterial, ShaderChunk } from "three";
import { EDGE_SAFE } from "../baked-materials";

const CREAM = "#fff0da";

const edgeSafe = (chunk: string) =>
  chunk.replaceAll("varying ", `${EDGE_SAFE} varying `);

/** What the marking is made of, in GLSL, and how much of it a full mark takes. */
const MARKINGS = {
  /** A stripe is the coat times this: darker and warmer. */
  coat: { colour: "instanceColor.rgb * vec3(0.58, 0.4, 0.38)", weight: "0.6" },
  /** The border of a wing is nearly ink. */
  wing: { colour: "vec3(0.033, 0.022, 0.069)", weight: "0.9" },
} as const;

export type Marking = keyof typeof MARKINGS;

export function isMarking(name: string): name is Marking {
  return name in MARKINGS;
}

/** Makes a lit material read that pattern; each copy's colour is its own. */
export function coated(material: MeshStandardMaterial, marking: Marking): void {
  const { colour, weight } = MARKINGS[marking];
  // Both markings come from this one function, which three would otherwise take for one shader.
  material.customProgramCacheKey = () => marking;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cream = { value: new Color(CREAM) };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 cream;`,
      )
      .replace(
        "#include <color_pars_vertex>",
        edgeSafe(ShaderChunk.color_pars_vertex),
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        vec3 marked = mix(instanceColor.rgb, ${colour}, color.r * ${weight});
        vColor.rgb = mix(marked, cream, color.b) * color.g;`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_pars_fragment>",
      edgeSafe(ShaderChunk.color_pars_fragment),
    );
  };
}

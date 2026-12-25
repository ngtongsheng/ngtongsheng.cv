/** Materials for everything that stands still: its light is baked, so nothing here is lit live. */
import {
  CustomBlending,
  DoubleSide,
  DstColorFactor,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
} from "three";
import { swayGlsl, WIND_GLSL, type WindAnswer } from "./wind";

/**
 * Multiplies what is already drawn by the material colour, as far as its alpha says. Used where
 * something darkens a baked surface, so the baked light stays in the result.
 */
export const multiplied = {
  transparent: true,
  premultipliedAlpha: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: DstColorFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/**
 * Before a varying in both shaders. Without it the edge of a sliver of a triangle reads colours from far outside it,
 * which show as single black pixels.
 */
export const EDGE_SAFE = "centroid";

/** A decoded image as a colour texture, rows in file order as the model's texture layout expects. */
export function colourTexture(image: ImageBitmap): Texture<ImageBitmap> {
  const texture = new Texture(image);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The awning is part of the one baked mesh, so it sways by where its points are: in the cafe's
 * own frame (art/scenes/cafe-corner.py: CAFE_AT, CAFE_TURN), strongest at the front edge and
 * still where it meets the wall.
 */
const AWNING_SWAY = `
  vec2 off = vec2(world.x + 1.5, -world.z - 2.1);
  vec2 local = vec2(0.9553 * off.x - 0.2955 * off.y, 0.2955 * off.x + 0.9553 * off.y);
  float free = smoothstep(2.1, 3.0, -local.y) * (1.0 - smoothstep(3.25, 3.4, -local.y))
    * (1.0 - smoothstep(2.46, 2.6, abs(local.x)))
    * smoothstep(1.55, 1.7, world.y) * (1.0 - smoothstep(2.4, 2.55, world.y));
  // One phase along its whole width: the rod under the front edge has points only at its ends.
  world.y += free * 0.012 * sin(time * 2.1);
`;

/** Surface colour and light in one texture: light = range * s / (1 - s). */
export function bakedMaterial(
  map: Texture,
  range: number,
  time: IUniform<number>,
  awning = false,
): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { map: { value: map }, range: { value: range }, time },
    vertexShader: `
      uniform float time;
      ${EDGE_SAFE} varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        ${awning ? AWNING_SWAY : ""}
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform float range;
      ${EDGE_SAFE} varying vec2 vUv;
      void main() {
        vec3 s = min(texture2D(map, vUv).rgb, vec3(254.5 / 255.0));
        gl_FragColor = vec4(range * s / (1.0 - s), 1.0);
      }`,
  });
}

/**
 * Copies of one mesh, a plant or something solid: vertex colour x the copy's tint x the
 * brightness step that the vertex's _slot picks. A plant moves with the wind; `top` is the
 * highest stored y of its mesh.
 */
export function copiesMaterial(
  time: IUniform<number>,
  { coloured, wind, top }: { coloured: boolean; wind: WindAnswer; top: number },
): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      time,
      reach: { value: wind.reach },
      sheen: { value: wind.sheen ?? 0 },
      top: { value: top },
    },
    vertexShader: `
      uniform float time;
      uniform float reach;
      uniform float sheen;
      uniform float top;
      attribute float _slot;
      attribute vec3 plantTint;
      attribute vec3 stepsA;
      attribute vec3 stepsB;
      attribute vec3 stepsC;
      ${coloured ? "attribute vec3 color;" : ""}
      ${EDGE_SAFE} varying vec3 vColour;
      ${WIND_GLSL}
      void main() {
        int slot = int(_slot + 0.5);
        mat3 steps = mat3(stepsA, stepsB, stepsC);
        vColour = plantTint * steps[slot / 3][slot % 3]${coloured ? " * color" : ""};
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        ${swayGlsl(wind.manner)}
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      ${EDGE_SAFE} varying vec3 vColour;
      void main() {
        gl_FragColor = vec4(vColour, 1.0);
      }`,
  });
}

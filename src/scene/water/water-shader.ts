/** How water that lies flat looks: its bed shows through near the shore, the sky and the lamps shine on its ripples. */
import {
  type IUniform,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
} from "three";
import { SKY_GRADIENT, skyUniforms } from "../sky/sky";
import type { SkyLook } from "../sky/sky-looks";

/** Metres per second where the water runs fastest, and seconds until the ripples it carries start anew. */
const FLOW = 0.45;
const RENEW = 5;

export interface WaterLight {
  /** The direction in which the look's sun or moon shines. */
  sun: Vector3;
  /** The lamps whose light the water shows. */
  lamps: readonly Vector3[];
}

/** The uniforms of `waterColour`, one set for the flat water and for the lips of the falls. */
export function waterUniforms(
  look: SkyLook,
  ripples: Texture,
  { sun, lamps }: WaterLight,
  time: IUniform<number>,
) {
  const { shallow, deep, clear, line, glint, lamps: lampLight } = look.water;
  return {
    ...skyUniforms(look, sun),
    ripples: { value: ripples },
    time,
    lamps: { value: lamps },
    shallow: { value: new Vector3(...shallow) },
    deep: { value: new Vector3(...deep) },
    clear: { value: clear },
    line: { value: new Vector3(...line) },
    glint: { value: new Vector3(...glint) },
    lampLight: { value: new Vector3(...lampLight) },
  };
}

export type WaterUniforms = ReturnType<typeof waterUniforms>;

/**
 * GLSL of `waterColour(place, depth, flow, wood)`, premultiplied: the water at a point of its surface. `depth` is in
 * metres, `flow` in shares of the full speed to the right and to the front, `wood` how close wood stands.
 */
export function waterColourGlsl(lamps: number) {
  return `
      ${SKY_GRADIENT}
      uniform sampler2D ripples;
      uniform float time;
      uniform vec3 lamps[${lamps}];
      uniform vec3 shallow;
      uniform vec3 deep;
      uniform float clear;
      uniform vec3 line;
      uniform vec3 glint;
      uniform vec3 lampLight;
      // Ripples of one size, carried along and renewed in turns, so that uneven flow never stretches them.
      // Slope to the right, slope to the front and height, each from -1 to 1.
      vec3 carried(vec3 place, vec2 flow, float tile, vec2 drift, float shift) {
        vec2 at = (place.xz - drift * time) / tile;
        vec2 far = flow * ${(FLOW * RENEW).toFixed(2)} / tile;
        float turn = fract(time / ${RENEW.toFixed(1)} + shift);
        float other = fract(turn + 0.5);
        vec3 one = texture2D(ripples, at - far * (turn - 0.5)).rgb;
        vec3 two = texture2D(ripples, at + 0.43 - far * (other - 0.5)).rgb;
        return mix(one, two, abs(turn * 2.0 - 1.0)) * 2.0 - 1.0;
      }
      vec3 facing(vec2 slope) {
        return normalize(vec3(-slope.x, 1.0, -slope.y));
      }
      vec4 waterColour(vec3 place, float surface, vec2 flow, float wood) {
        vec3 wide = carried(place, flow, 2.6, vec2(0.05, 0.03), 0.0);
        vec3 small = carried(place, flow, 1.1, vec2(-0.04, 0.06), 0.3);
        vec2 slope = wide.xy * 0.6 + small.xy * 0.4;
        float swell = wide.z * 0.6 + small.z * 0.4;
        vec3 toEye = normalize(cameraPosition - place);
        vec3 up = facing(slope * 0.4);

        float thick = 1.0 - exp(-max(surface, 0.0) / clear);
        vec3 colour = mix(shallow, deep, smoothstep(0.1, 0.9, thick + swell * 0.12)) * thick;

        float mirror = 0.03 + 0.97 * pow(1.0 - max(dot(up, toEye), 0.0), 4.5);
        vec3 aim = reflect(-toEye, up);
        aim.y = abs(aim.y);
        // All of a low sun's orange glow on blue water makes it grey, so only the crests catch it.
        float crest = smoothstep(0.15, 0.6, swell);
        colour = mix(colour, mix(plainSky(aim), skyColour(aim), 0.5 * crest), mirror);
        float cover = mix(thick, 1.0, mirror);

        // Only the steepest ripples turn toward a sun that stands behind the viewer.
        vec3 steep = facing(slope * 2.5);
        float flash = max(dot(steep, normalize(toEye + toSun)), 0.0);
        // Soft and never white: small bright spots read as flecks that float on the water.
        vec3 light = glint * thick * (0.07 * pow(flash, 60.0) + 0.09 * pow(flash, 400.0));
        // Toward a low sun even level water flashes, so there only the crests do.
        float into = smoothstep(0.1, -0.5, dot(normalize(toEye.xz), normalize(toSun.xz)));
        light *= mix(1.0, crest, into);
        for (int i = 0; i < ${lamps}; i++) {
          vec3 gap = lamps[i] - place;
          float away = dot(gap, gap);
          float shine = max(dot(facing(slope * 0.16), normalize(toEye + gap / sqrt(away))), 0.0);
          light += lampLight * pow(shine, 900.0) * 6.0 / (6.0 + away);
        }
        colour += light;

        // The water ends softly within a finger's depth; the line runs just inside and breathes with the swell.
        float edge = smoothstep(0.0, 0.03, surface);
        float brim = surface + swell * 0.035;
        float rim = max(smoothstep(0.06, 0.03, brim), smoothstep(0.55, 0.95, wood + swell * 0.35)) * 0.55;
        colour = mix(colour, line, rim);
        cover = mix(cover, 1.0, rim);
        return vec4(colour, cover) * edge;
      }`;
}

/**
 * The geometry's `color` holds depth, flow to the right and flow to the front, its `uv` how close wood stands
 * (art/sky/water.py). `depth` is what the stored depth starts from and spans.
 */
export function waterMaterial(
  uniforms: WaterUniforms,
  depth: { low: number; span: number },
): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: {
      ...uniforms,
      span: { value: new Vector2(depth.low, depth.span) },
    },
    vertexShader: `
      uniform vec2 span;
      attribute vec4 color;
      varying vec3 vPlace;
      varying float vDepth;
      varying vec2 vFlow;
      varying float vWood;
      void main() {
        vec4 place = modelMatrix * vec4(position, 1.0);
        vPlace = place.xyz;
        vDepth = span.x + span.y * color.r;
        vFlow = color.gb * 2.0 - 1.0;
        vWood = uv.x;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: `
      ${waterColourGlsl(uniforms.lamps.value.length)}
      varying vec3 vPlace;
      varying float vDepth;
      varying vec2 vFlow;
      varying float vWood;
      void main() {
        gl_FragColor = waterColour(vPlace, vDepth, vFlow, vWood);
      }`,
  });
}

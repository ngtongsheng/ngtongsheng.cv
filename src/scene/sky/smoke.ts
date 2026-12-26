/** The smoke of every chimney and of the camp fire: puffs of the clouds' picture, moved by the vertex shader. */
import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
  Vector3,
} from "three";
import layout from "../../../public/scene/land/layout.json";
import { WIND_GLSL } from "../wind";
import type { SkyFiles } from "./load-sky";
import type { SkyLook } from "./sky-looks";

/** Puffs in the air above one mouth at any time. */
export const PUFFS = 16;

interface Plume {
  /** Metres a puff climbs, and lives per second. */
  rise: number;
  rate: number;
  /** Metres downwind at one metre up; it grows faster than the height. */
  lean: number;
  /** Width of a new puff, and how much more each metre of climb makes it. */
  from: number;
  grow: number;
  /** How much a puff hides at its thickest. */
  cover: number;
  /** A wood fire in the open: greyer, and lit from below while it burns bright. */
  fire: boolean;
}

const CHIMNEY: Plume = {
  rise: 2.6,
  rate: 0.085,
  lean: 0.2,
  from: 0.34,
  grow: 0.34,
  cover: 0.85,
  fire: false,
};
const CAMP_FIRE: Plume = {
  rise: 2.3,
  rate: 0.13,
  lean: 0.24,
  from: 0.3,
  grow: 0.32,
  cover: 0.55,
  fire: true,
};

/** One instance per puff. `mouths` is `smoke` of the layout: where each plume starts, by name. */
export function plumeGeometry(mouths: Record<string, readonly number[]>) {
  const from: number[] = [];
  /** rise, lean, width and growth of the puff. */
  const course: number[] = [];
  /** Its place in the plume's life, lives per second, cover, and the plume's own number. */
  const birth: number[] = [];
  const fire: number[] = [];
  for (const [n, [name, mouth]] of Object.entries(mouths).entries()) {
    const plume = name === "camp-fire" ? CAMP_FIRE : CHIMNEY;
    // Each plume keeps its own pace.
    const own = (n * 0.618 + 0.2) % 1;
    for (let i = 0; i < PUFFS; i++) {
      from.push(...mouth);
      course.push(plume.rise, plume.lean, plume.from, plume.grow);
      // A little out of step, so that the puffs bunch and leave gaps.
      const late = 0.35 * ((i * 0.755 + own) % 1);
      birth.push(
        (i + late) / PUFFS,
        plume.rate * (0.85 + 0.3 * own),
        plume.cover,
        own,
      );
      fire.push(plume.fire ? 1 : 0);
    }
  }
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  for (const [name, values, width] of [
    ["mouth", from, 3],
    ["course", course, 4],
    ["birth", birth, 4],
    ["fire", fire, 1],
  ] as const)
    geometry.setAttribute(
      name,
      new InstancedBufferAttribute(new Float32Array(values), width),
    );
  geometry.instanceCount = from.length / 3;
  return geometry;
}

/** All plumes in one draw. `clouds` is the clouds' picture, which stays with its owner. */
export function createSmoke(
  clouds: { texture: Texture; rows: SkyFiles["clouds"]["rows"] },
  { colour, ember }: SkyLook["smoke"],
  time: IUniform<number>,
) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      sheet: { value: clouds.texture },
      row: { value: clouds.rows.puff },
      rows: { value: Object.keys(clouds.rows).length },
      time,
      colour: { value: new Vector3(...colour) },
      ember: { value: new Vector3(...ember) },
    },
    vertexShader: `
      uniform float time;
      uniform vec3 colour;
      uniform vec3 ember;
      attribute vec3 mouth;
      attribute vec4 course;
      attribute vec4 birth;
      attribute float fire;
      varying vec2 vAt;
      varying vec3 vColour;
      varying float vCover;
      ${WIND_GLSL}
      void main() {
        float flight = time * birth.y + birth.x;
        float age = fract(flight);
        float born = time - age / birth.y;
        // No two puffs alike, and another one after each life.
        float odd = fract(sin((floor(flight) + birth.x * 31.0 + birth.w * 7.0) * 12.9898) * 43758.5453);
        // The fire and the stoves draw in breaths: thick for a while, then thin.
        float breath = 0.72 + 0.28 * sin(born * (0.7 + 0.8 * birth.w) + 6.2832 * birth.w);

        float climbed = course.x * age * (1.3 - 0.3 * age);
        float size = (course.z + course.w * climbed) * (0.7 + 0.6 * odd);
        vec3 at = mouth;
        // A new puff still sits in the pot, whose rim hides its lower part.
        at.y += climbed - 0.04;
        at.xz += WIND * course.y * pow(climbed, 1.6) * (0.75 + 0.6 * windAt(mouth.xz));
        at.xz += ACROSS * climbed * (0.09 * sin(2.4 * climbed - 1.3 * born + 6.2832 * birth.w) + 0.14 * (odd - 0.5));

        float turn = (odd - 0.5) * (2.0 + age);
        vec2 corner = position.xy * vec2(size * 1.3, size);
        vec4 middle = viewMatrix * vec4(at, 1.0);
        middle.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * corner;
        vAt = position.xy + 0.5;
        if (odd > 0.5) vAt.x = 1.0 - vAt.x;

        float pale = dot(colour, vec3(0.2126, 0.7152, 0.0722));
        vColour = mix(colour, vec3(pale * 0.55), fire);
        vColour += ember * fire * exp(-2.6 * climbed);
        vCover = birth.z * breath * smoothstep(0.0, 0.02, age) * pow(1.0 - age, 1.2);
        gl_Position = projectionMatrix * middle;
      }`,
    // The third picture of a row is how much the cloud covers.
    fragmentShader: `
      uniform sampler2D sheet;
      uniform float row;
      uniform float rows;
      varying vec2 vAt;
      varying vec3 vColour;
      varying float vCover;
      void main() {
        float across = clamp(vAt.x, 0.01, 0.99);
        float thick = texture2D(sheet, vec2((2.0 + across) / 3.0, (row + 1.0 - vAt.y) / rows), 1.0).r;
        thick *= 1.0 - smoothstep(0.55, 1.0, length(vAt * 2.0 - 1.0));
        // Darker underneath, so that a puff has a body and shows against a white cloud.
        gl_FragColor = vec4(vColour * mix(0.45, 1.08, smoothstep(0.2, 0.75, vAt.y)), thick * vCover);
      }`,
  });
  const mesh = new Mesh(plumeGeometry(layout.smoke), material);
  mesh.name = "smoke";
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

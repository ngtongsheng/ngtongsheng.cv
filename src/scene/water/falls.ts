/** The two waterfalls, the spray at their lips and the mist at their ends. */
import {
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
  Vector3,
} from "three";
import { layerOrder } from "../sky/clouds";
import type { SkyFiles } from "../sky/load-sky";
import type { SkyLook } from "../sky/sky-looks";
import { meshNamed } from "../static-parts";
import { type WaterUniforms, waterColourGlsl } from "./water-shader";

/** What art/sky/falls.py stores as 1: metres fallen and metres of water at the lip. */
const DROP = 16;
const DEEPEST = 1;

/** Puffs per fall at its end, and small ones at its lip. */
const MIST = 11;
const SPRAY = 5;

function sheetMaterial(look: SkyLook, water: WaterUniforms) {
  const { lit, shade } = look.falls;
  return new ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: DoubleSide,
    // Seen from behind, a sheet is the same water.
    forceSinglePass: true,
    uniforms: {
      ...water,
      lit: { value: new Vector3(...lit) },
      shade: { value: new Vector3(...shade) },
    },
    vertexShader: `
      attribute vec4 color;
      varying vec3 vPlace;
      varying vec2 vFlow;
      varying float vAcross;
      varying float vFallen;
      varying float vSheet;
      varying float vShare;
      varying float vDepth;
      void main() {
        vec4 place = modelMatrix * vec4(position, 1.0);
        vPlace = place.xyz;
        // The exporter puts the way the water flows where a normal would be.
        vFlow = normal.xz;
        vAcross = uv.x * 2.0 - 1.0;
        vFallen = uv.y * ${DROP.toFixed(1)};
        vSheet = color.r;
        vShare = color.g;
        vDepth = color.b * ${DEEPEST.toFixed(1)};
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: `
      ${waterColourGlsl(water.lamps.value.length)}
      uniform vec3 lit;
      uniform vec3 shade;
      varying vec3 vPlace;
      varying vec2 vFlow;
      varying float vAcross;
      varying float vFallen;
      varying float vSheet;
      varying float vShare;
      varying float vDepth;
      // Lumps drawn out along the fall. They ride on the time the water has been falling, so they speed up and stretch.
      float lumps(float flight, float wide, float tall, float pace, float shift) {
        vec2 at = vec2(vAcross * wide + shift, (flight - time * pace) * tall + shift * 1.7);
        return texture2D(ripples, at).b - 0.5;
      }
      void main() {
        float flight = sqrt(2.0 * vFallen / 9.8);
        float broad = lumps(flight, 0.8, 0.55, 0.7, vSheet);
        float fine = lumps(flight, 2.0, 0.9, 0.8, vSheet + 0.31);
        float strand = clamp(0.5 + broad * 2.6 + fine * 1.8, 0.0, 1.0);
        float down = vShare * vShare;

        // Whole at the top, holes open between the strands further down.
        float open = mix(-0.25, 0.45, smoothstep(0.05, 0.7, down));
        float body = smoothstep(open - 0.12, open + 0.16, strand);
        float sides = 1.0 - smoothstep(0.62, 1.0, abs(vAcross) + fine * 0.9 * smoothstep(0.0, 1.0, vFallen));
        float cover = body * sides * (1.0 - smoothstep(0.42, 0.97, down));

        float broken = smoothstep(0.1, 1.3, vFallen);
        float white = clamp(broken * (0.3 + 0.9 * smoothstep(0.25, 0.75, strand)) + down, 0.0, 1.0);
        float light = clamp(0.5 - 0.4 * vAcross * toSun.x + broad * 2.4 + fine * 1.4, 0.0, 1.0);
        vec3 foam = mix(shade, lit, light);
        vec3 colour = mix(mix(deep, shallow, 0.7 + fine), foam, white);
        cover *= mix(0.82, 0.97, white);
        vec4 falling = vec4(colour * cover, cover);

        // The middle sheet leaves the lip as the flat water itself; the others part from it on the way down.
        if (abs(vSheet - 0.5) > 0.25) falling *= 0.92 * smoothstep(0.0, 0.5, vFallen);
        else if (vFallen < 0.6) {
          vec4 flat_ = waterColour(vPlace, vDepth, normalize(vFlow), 0.0);
          falling = mix(flat_, falling, smoothstep(0.0, 0.6, vFallen));
        }
        gl_FragColor = falling;
      }`,
  });
}

/** Evenly spread numbers from 0 to 1 that are the same on every visit. */
function spread(i: number, turn: number) {
  return (i * turn + 0.5) % 1;
}

type Fall = SkyFiles["falls"]["ends"][number];

function mistGeometry({ lip, foot, half }: Fall) {
  const from: number[] = [];
  const drift: number[] = [];
  /** Width in metres, where in its life a puff starts, lives per second, and how much it hides. */
  const puff: number[] = [];
  const way = foot.clone().sub(lip).setY(0).normalize();
  const side = new Vector3(-way.z, 0, way.x);
  for (let i = 0; i < MIST + SPRAY; i++) {
    const aside = spread(i, 0.618) * 2 - 1;
    const ahead = spread(i, 0.414) * 2 - 1;
    const size = spread(i, 0.755);
    const spray = i >= MIST;
    const at = spray
      ? lip
          .clone()
          .addScaledVector(way, 0.6)
          .setY(lip.y - 0.9)
      : foot.clone().addScaledVector(way, ahead * 0.9);
    at.addScaledVector(side, aside * half * (spray ? 0.9 : 1.6));
    if (!spray) at.y += spread(i, 0.273) * 2.2 - 1.3;
    from.push(at.x, at.y, at.z);
    const go = way.clone().multiplyScalar(spray ? 0.5 : 1.3);
    go.addScaledVector(side, aside * (spray ? 0.3 : 0.8));
    drift.push(go.x, spray ? -0.5 : -1.1 + size, go.z);
    puff.push(
      spray ? 0.6 + size * 0.5 : 2.4 + size * 2.2,
      spread(i, 0.618),
      spray ? 0.55 + size * 0.35 : 0.11 + size * 0.08,
      spray ? 0.45 : 0.85,
    );
  }
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  for (const [name, values, width] of [
    ["from", from, 3],
    ["drift", drift, 3],
    ["puff", puff, 4],
  ] as const)
    geometry.setAttribute(
      name,
      new InstancedBufferAttribute(new Float32Array(values), width),
    );
  geometry.instanceCount = from.length / 3;
  return geometry;
}

/** Shaped by the small puffs of the clouds' picture. */
function mistMaterial(
  look: SkyLook,
  clouds: CloudPicture,
  time: IUniform<number>,
) {
  const { lit, shade } = look.falls;
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      sheet: { value: clouds.texture },
      row: { value: clouds.rows.puff },
      rows: { value: Object.keys(clouds.rows).length },
      time,
      colour: {
        value: new Vector3(...shade).lerp(new Vector3(...lit), 0.75),
      },
    },
    vertexShader: `
      uniform float time;
      attribute vec3 from;
      attribute vec3 drift;
      attribute vec4 puff;
      varying vec2 vAt;
      varying float vCover;
      void main() {
        float age = fract(puff.y + time * puff.z);
        vec4 middle = viewMatrix * vec4(from + drift * age, 1.0);
        float size = puff.x * (0.55 + 0.75 * age);
        // Turned, or the flat undersides of the picture would line up to a ledge.
        float turn = puff.y * 6.2832;
        middle.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size * 0.85;
        vAt = position.xy + 0.5;
        // Comes quickly and thins out slowly.
        vCover = puff.w * smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(0.35, 1.0, age));
        gl_Position = projectionMatrix * middle;
      }`,
    // The third picture of a row is how much the cloud covers.
    fragmentShader: `
      uniform sampler2D sheet;
      uniform float row;
      uniform float rows;
      uniform vec3 colour;
      varying vec2 vAt;
      varying float vCover;
      void main() {
        float across = clamp(vAt.x, 0.01, 0.99);
        // A smaller copy of the picture, so that mist is soft and no little cloud. It bleeds to the sides of its tile, so the
        // puff is rounded off again.
        float thick = texture2D(sheet, vec2((2.0 + across) / 3.0, (row + 1.0 - vAt.y) / rows), 2.0).r;
        thick *= 1.0 - smoothstep(0.45, 1.0, length(vAt * 2.0 - 1.0));
        gl_FragColor = vec4(colour, thick * vCover);
      }`,
  });
}

/** The part of both falls' sheets that is nearer to the lip of this one than to any other. */
function sheetGeometry(sheets: Mesh, own: Fall, falls: readonly Fall[]) {
  const { geometry, matrixWorld } = sheets;
  const { index } = geometry;
  if (!index) throw new Error("The falls have no index");
  const position = geometry.getAttribute("position");
  const corner = new Vector3();
  const away = ({ lip }: Fall) =>
    Math.hypot(corner.x - lip.x, corner.z - lip.z);
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    corner
      .fromBufferAttribute(position, index.getX(i))
      .applyMatrix4(matrixWorld);
    if (away(own) <= Math.min(...falls.map(away)))
      kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const part = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes))
    part.setAttribute(name, attribute);
  return part.setIndex(kept);
}

export interface CloudPicture {
  texture: Texture;
  rows: SkyFiles["clouds"]["rows"];
}

/**
 * `water` is the flat water's uniforms and `clouds` the clouds' picture; both stay with their owners, so that geometry and
 * materials are all there is to free.
 */
export function createFalls(
  { surface, ends }: SkyFiles["falls"],
  look: SkyLook,
  water: WaterUniforms,
  clouds: CloudPicture,
  time: IUniform<number>,
) {
  const both = meshNamed(surface, "falls");
  both.updateWorldMatrix(true, false);
  const falling = sheetMaterial(look, water);
  const fog = mistMaterial(look, clouds, time);
  const group = new Group();
  const parts = ends.map((end) => {
    const sheet = new Mesh(sheetGeometry(both, end, ends), falling);
    sheet.applyMatrix4(both.matrixWorld);
    const mist = new Mesh(mistGeometry(end), fog);
    mist.name = "mist";
    mist.frustumCulled = false;
    group.add(sheet, mist);
    return { sheet, mist };
  });
  return {
    group,
    /** `farthest` lists the falls by their index, the farthest first. Each is drawn over the clouds behind it. */
    sort(farthest: readonly number[]) {
      for (const [rank, i] of farthest.entries()) {
        const part = parts[i];
        if (!part) continue;
        part.sheet.renderOrder = layerOrder(rank + 0.4);
        part.mist.renderOrder = layerOrder(rank + 0.6);
      }
    },
  };
}

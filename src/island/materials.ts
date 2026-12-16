import {
  CanvasTexture,
  Color,
  type ColorRepresentation,
  DataTexture,
  LinearFilter,
  MeshBasicMaterial,
  type MeshBasicMaterialParameters,
  MeshToonMaterial,
  type MeshToonMaterialParameters,
  RedFormat,
  type WebGLProgramParametersWithUniforms,
} from "three";
import {
  type SurfaceDetail,
  type SurfaceKind,
  surfaceColour,
  surfaceFunctions,
  surfaceNormal,
  surfaceVaryings,
  surfaceVertex,
} from "./surface-detail";

/**
 * Adds a soft painted wash, paper grain and a warm rim light to a toon material,
 * so flat shapes read as hand-painted miniatures. With PAINT_DETAIL it also lays the
 * shared wood, stone, plaster or leaf paint over the surface, with a matching bump.
 */
function paintedSurface(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = `varying vec3 vPaintPos;\n${surfaceVaryings}\n${shader.vertexShader.replace(
    "#include <project_vertex>",
    `#include <project_vertex>
    vec4 paintPos = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      paintPos = instanceMatrix * paintPos;
    #endif
    vPaintPos = (modelMatrix * paintPos).xyz;
    ${surfaceVertex}`,
  )}`;
  shader.fragmentShader = `varying vec3 vPaintPos;
    ${surfaceVaryings}
    ${surfaceFunctions}
    float paintHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float paintNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(paintHash(i), paintHash(i + vec3(1,0,0)), f.x), mix(paintHash(i + vec3(0,1,0)), paintHash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(paintHash(i + vec3(0,0,1)), paintHash(i + vec3(1,0,1)), f.x), mix(paintHash(i + vec3(0,1,1)), paintHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float paintLayers(vec3 p){ return paintNoise(p) * 0.55 + paintNoise(p * 2.3 + 4.0) * 0.3 + paintNoise(p * 5.1 + 9.0) * 0.15; }
  ${shader.fragmentShader
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>\n${surfaceColour}`,
    )
    .replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>\n${surfaceNormal}`,
    )
    .replace(
      "#include <opaque_fragment>",
      `float wash = paintLayers(vPaintPos * 1.3), grain = paintLayers(vPaintPos * 9.0);
    outgoingLight *= 0.86 + wash * 0.24 + grain * 0.09;
    float rim = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0);
    outgoingLight += vec3(1.0, 0.76, 0.58) * rim * 0.17;
    #include <opaque_fragment>`,
    )}`;
}

function createTones(): DataTexture {
  const tones = new DataTexture(
    new Uint8Array([130, 170, 205, 235, 255]),
    5,
    1,
    RedFormat,
  );
  tones.minFilter = LinearFilter;
  tones.magFilter = LinearFilter;
  tones.needsUpdate = true;
  return tones;
}

export interface Palette {
  white: MeshToonMaterial;
  cream: MeshToonMaterial;
  coral: MeshToonMaterial;
  teal: MeshToonMaterial;
  plum: MeshToonMaterial;
  wood: MeshToonMaterial;
  darkWood: MeshToonMaterial;
  ink: MeshToonMaterial;
  vinylBlack: MeshToonMaterial;
  mustard: MeshToonMaterial;
  /** Windows and lanterns; brightened while an answer streams. */
  warmGlow: MeshBasicMaterial;
  cyanGlow: MeshBasicMaterial;
  fire: MeshBasicMaterial;
}

export interface Paint {
  toon(
    colour: ColorRepresentation,
    extra?: MeshToonMaterialParameters,
  ): MeshToonMaterial;
  /** A toon material carrying painted wood, stone, plaster or leaf detail. */
  surface(
    kind: SurfaceKind,
    colour: ColorRepresentation,
    extra?: MeshToonMaterialParameters,
  ): MeshToonMaterial;
  /** Unlit, fog-free colour pushed above 1 so bloom picks it up. */
  lit(
    colour: ColorRepresentation,
    power: number,
    extra?: MeshBasicMaterialParameters,
  ): MeshBasicMaterial;
  colours: Palette;
}

export function createPaint(detail: SurfaceDetail): Paint {
  const tones = createTones();
  const toon: Paint["toon"] = (colour, extra = {}) => {
    const material = new MeshToonMaterial({
      color: colour,
      gradientMap: tones,
      ...extra,
    });
    material.onBeforeCompile = paintedSurface;
    return material;
  };
  const surface: Paint["surface"] = (kind, colour, extra = {}) => {
    const material = toon(colour, extra);
    const uniforms = detail.uniforms(kind);
    material.defines = { PAINT_DETAIL: "" };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      paintedSurface(shader);
    };
    return material;
  };
  const lit: Paint["lit"] = (colour, power, extra = {}) =>
    new MeshBasicMaterial({
      color: new Color(colour).multiplyScalar(power),
      fog: false,
      ...extra,
    });
  return {
    toon,
    surface,
    lit,
    colours: {
      white: surface("plaster", 0xfff5e6),
      cream: surface("plaster", 0xffe9c8),
      coral: surface("plaster", 0xee6a55),
      teal: surface("plaster", 0x3fbfb2),
      plum: surface("plaster", 0x6a4a8a),
      wood: surface("wood", 0x9a6a4a),
      darkWood: surface("wood", 0x5d4037),
      ink: toon(0x33294a),
      vinylBlack: toon(0x201b2c),
      mustard: surface("plaster", 0xf0b64a),
      warmGlow: lit(0xffd27a, 2.4),
      cyanGlow: lit(0x74f2ff, 2.2),
      fire: lit(0xff9a3c, 3),
    },
  };
}

/** A round, soft-edged sprite for pollen and fireflies. */
export function createSoftDot(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const pen = canvas.getContext("2d");
  if (pen) {
    const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

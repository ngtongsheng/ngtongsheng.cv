import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type Texture,
  Vector4,
} from "three";
import { ATLAS_CHANNEL, paintSurfaceAtlas } from "./surface-atlas";

export type SurfaceKind =
  | "wood"
  | "bark"
  | "stone"
  | "boulder"
  | "plaster"
  | "leaf"
  | "grass"
  | "gravel";

interface SurfaceStyle {
  channel: number;
  /** Texture repeats per world unit. */
  scale: number;
  /** Bump strength; the atlas value is the height. */
  bump: number;
  /** How far the atlas value lightens or darkens the base colour. */
  tone: number;
  /** Runs the grain up the surface instead of across, for bark. */
  turn?: boolean;
}

const styles: Record<SurfaceKind, SurfaceStyle> = {
  wood: { channel: ATLAS_CHANNEL.wood, scale: 0.55, bump: 0.008, tone: 0.42 },
  bark: {
    channel: ATLAS_CHANNEL.wood,
    scale: 0.5,
    bump: 0.016,
    tone: 0.5,
    turn: true,
  },
  stone: { channel: ATLAS_CHANNEL.stone, scale: 0.6, bump: 0.02, tone: 0.5 },
  /** Weathered rock: broad brushy wash rather than cobbles, so strata colour carries the read. */
  boulder: {
    channel: ATLAS_CHANNEL.plaster,
    scale: 0.55,
    bump: 0.014,
    tone: 0.28,
  },
  plaster: {
    channel: ATLAS_CHANNEL.plaster,
    scale: 0.32,
    bump: 0.006,
    tone: 0.2,
  },
  leaf: { channel: ATLAS_CHANNEL.leaf, scale: 0.7, bump: 0.014, tone: 0.32 },
  grass: { channel: ATLAS_CHANNEL.leaf, scale: 0.42, bump: 0.008, tone: 0.18 },
  gravel: { channel: ATLAS_CHANNEL.stone, scale: 1.2, bump: 0.01, tone: 0.3 },
};

/** Object-space position and normal, so the paint stays put while the island turns. */
export const surfaceVertex = `
  #ifdef PAINT_DETAIL
    vSurfacePos = paintPos.xyz;
    vec3 surfaceNormal = objectNormal;
    #ifdef USE_INSTANCING
      surfaceNormal = mat3(instanceMatrix) * surfaceNormal;
    #endif
    vSurfaceNormal = surfaceNormal;
  #endif`;

export const surfaceVaryings = `
  #ifdef PAINT_DETAIL
    varying vec3 vSurfacePos;
    varying vec3 vSurfaceNormal;
  #endif`;

/** Triplanar sample of the shared atlas, so any shape takes the paint without UVs. */
export const surfaceFunctions = `
  #ifdef PAINT_DETAIL
    uniform sampler2D uSurfaceAtlas;
    uniform vec4 uSurfaceMask;
    uniform vec4 uSurfaceStyle;
    uniform float uSurfaceOn;
    float surfaceHeight() {
      vec3 w = pow(abs(normalize(vSurfaceNormal)), vec3(4.0));
      w /= w.x + w.y + w.z;
      vec3 p = vSurfacePos * uSurfaceStyle.x;
      vec2 side = mix(p.zy, p.yz, uSurfaceStyle.w);
      vec2 front = mix(p.xy, p.yx, uSurfaceStyle.w);
      vec4 t = texture2D(uSurfaceAtlas, side) * w.x + texture2D(uSurfaceAtlas, p.xz) * w.y + texture2D(uSurfaceAtlas, front) * w.z;
      return dot(t, uSurfaceMask);
    }
  #endif`;

export const surfaceColour = `
  #ifdef PAINT_DETAIL
    float surface = 0.5;
    if (uSurfaceOn > 0.5) surface = surfaceHeight();
    diffuseColor.rgb *= 1.0 + (surface - 0.5) * uSurfaceStyle.z;
  #endif`;

/** Bump from the atlas height through screen-space derivatives; no tangents needed. */
export const surfaceNormal = `
  #ifdef PAINT_DETAIL
    if (uSurfaceOn > 0.5) {
      vec3 sx = dFdx(-vViewPosition);
      vec3 sy = dFdy(-vViewPosition);
      vec3 r1 = cross(sy, normal);
      vec3 r2 = cross(normal, sx);
      float det = dot(sx, r1);
      vec2 dh = vec2(dFdx(surface), dFdy(surface)) * uSurfaceStyle.y;
      normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
    }
  #endif`;

export interface SurfaceDetail {
  atlas: Texture;
  /** Shared by every painted material; 0 skips the texture work on the lightest tier. */
  on: { value: number };
  uniforms(kind: SurfaceKind): Record<string, { value: unknown }>;
}

export function createSurfaceDetail(size: number, seed: number): SurfaceDetail {
  const atlas = new DataTexture(paintSurfaceAtlas(size, seed), size, size);
  atlas.wrapS = RepeatWrapping;
  atlas.wrapT = RepeatWrapping;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.magFilter = LinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = 4;
  atlas.needsUpdate = true;
  const atlasUniform = { value: atlas };
  const on = { value: 1 };
  return {
    atlas,
    on,
    uniforms(kind) {
      const { channel, scale, bump, tone, turn } = styles[kind];
      const mask = new Vector4();
      mask.setComponent(channel, 1);
      return {
        uSurfaceAtlas: atlasUniform,
        uSurfaceOn: on,
        uSurfaceMask: { value: mask },
        uSurfaceStyle: {
          value: new Vector4(scale, bump, tone, turn ? 1 : 0),
        },
      };
    },
  };
}

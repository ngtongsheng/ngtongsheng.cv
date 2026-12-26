/** The painted sky and its stars. */
import {
  BufferGeometry,
  Float32BufferAttribute,
  type IUniform,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import type { SkyLook } from "./sky-looks";

/**
 * `skyColour(aim)`, the colour of the sky in the unit direction `aim`, for any shader that shows or reflects it.
 * Its uniforms come from `skyUniforms`.
 */
export const SKY_GRADIENT = `
  uniform vec4 stops[8];
  uniform vec3 toSun;
  uniform vec3 glow;
  uniform float glowWidth;
  uniform float glowShare;
  // 1 toward the sun, 0 on the far side of the sky.
  float sunward(vec3 aim) {
    return pow(clamp(0.5 + 0.5 * dot(aim, toSun), 0.0, 1.0), 1.0 / glowWidth);
  }
  /** The sky without the glow. */
  vec3 plainSky(vec3 aim) {
    vec3 colour = stops[0].yzw;
    for (int i = 1; i < 8; i++) {
      float gap = max(stops[i].x - stops[i - 1].x, 1e-4);
      colour = mix(colour, stops[i].yzw, clamp((aim.y - stops[i - 1].x) / gap, 0.0, 1.0));
    }
    return colour;
  }
  vec3 skyColour(vec3 aim) {
    return mix(plainSky(aim), glow, glowShare * sunward(aim));
  }`;

/** `sun` is the direction in which the look's sun or moon shines. */
export function skyUniforms(
  { stops, glow }: Pick<SkyLook, "stops" | "glow">,
  sun: Vector3,
) {
  return {
    // The shader reads eight rows, so the last stop fills what a look leaves free.
    stops: {
      value: Array.from({ length: 8 }, (_, i) => {
        const row = stops[Math.min(i, stops.length - 1)] ?? [0, 0, 0, 0];
        return new Vector4(...row);
      }),
    },
    toSun: { value: sun.clone().normalize().negate() },
    glow: { value: new Vector3(...glow.colour) },
    glowWidth: { value: glow.width },
    glowShare: { value: glow.strength },
  };
}

export function createSky(look: SkyLook, sun: Vector3, time: IUniform<number>) {
  const geometry = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const uniforms = {
    ...skyUniforms(look, sun),
    stars: { value: look.stars.bright },
    starHaze: { value: new Vector2(...look.stars.haze) },
    time,
    unproject: { value: new Matrix4() },
    turn: { value: new Matrix4() },
  };
  const material = new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms,
    vertexShader: `
      uniform mat4 unproject;
      uniform mat4 turn;
      varying vec3 vAim;
      void main() {
        vAim = (turn * vec4((unproject * vec4(position.xy, 1.0, 1.0)).xyz, 0.0)).xyz;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      ${SKY_GRADIENT}
      uniform float stars;
      uniform vec2 starHaze;
      uniform float time;
      varying vec3 vAim;
      vec3 hash(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }
      // At most one star in each cell of a grid on a cube round the viewer, so that none is ever cut at a border.
      // pixel is the angle one drawn pixel covers: a star is never smaller, or it would shimmer as the view leans.
      vec3 starLight(vec3 aim, float pixel, float haze) {
        vec3 size = abs(aim);
        int axis = size.x > max(size.y, size.z) ? 0 : size.y > size.z ? 1 : 2;
        vec3 face = aim / size[axis];
        vec2 at = axis == 0 ? face.yz : axis == 1 ? face.xz : face.xy;
        vec2 cell = floor(at * 90.0);
        vec3 which = vec3(cell, float(axis) * 2.0 + step(0.0, aim[axis]));
        vec3 place = hash(which);
        // Few show through a pale haze.
        if (place.z > 0.3 * mix(1.0, 0.15, smoothstep(starHaze.x, starHaze.y, haze))) return vec3(0.0);
        vec3 kind = hash(which + 41.0);
        vec2 spot = (cell + 0.25 + 0.5 * place.xy) / 90.0;
        vec3 star = face;
        if (axis == 0) star.yz = spot;
        else if (axis == 1) star.xz = spot;
        else star.xy = spot;
        // Most are small and faint.
        float big = kind.x * kind.x * kind.x;
        float radius = mix(0.00045, 0.0013, big);
        float reach = max(radius, 1.2 * pixel);
        float disc = 1.0 - smoothstep(0.3 * reach, reach, distance(aim, normalize(star)));
        float bright = mix(0.06, 1.0, big) * radius * radius / (reach * reach);
        // One in five twinkles, a turn every four to nine seconds.
        if (kind.z < 0.2) bright *= 1.0 + 0.6 * sin(time * (0.7 + 4.0 * kind.z) + 6.28 * place.x);
        vec3 tint = kind.y < 0.09 ? vec3(1.35, 0.85, 0.45) : kind.y > 0.91 ? vec3(0.5, 0.8, 1.6) : vec3(0.95, 1.0, 1.1);
        return tint * bright * disc;
      }
      void main() {
        vec3 aim = normalize(vAim);
        vec3 colour = skyColour(aim);
        float pixel = length(dFdx(aim));
        if (stars > 0.0) colour += stars * starLight(aim, pixel, dot(colour, vec3(0.2126, 0.7152, 0.0722)));
        gl_FragColor = vec4(colour, 1.0);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    /** Turns the sky to the camera. Call it before the scene is drawn. */
    aim(camera: PerspectiveCamera) {
      uniforms.unproject.value.copy(camera.projectionMatrixInverse);
      uniforms.turn.value.copy(camera.matrixWorld);
    },
  };
}

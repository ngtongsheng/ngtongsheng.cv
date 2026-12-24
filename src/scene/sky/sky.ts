/** The painted sky, its stars and the clouds, which are drawn apart so that their edges can fray. */
import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  type IUniform,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { SkyLook } from "./sky-looks";

/** The clouds are soft, so half the picture size is enough for them. */
const CLOUD_SCALE = 0.5;

/**
 * `skyColour(aim)`, the colour of the sky in the unit direction `aim`, for any shader that shows or reflects it.
 * Its uniform `stops` comes from `skyStops`.
 */
export const SKY_GRADIENT = `
  uniform vec4 stops[8];
  vec3 skyColour(vec3 aim) {
    vec3 colour = stops[0].yzw;
    for (int i = 1; i < 8; i++) {
      float gap = max(stops[i].x - stops[i - 1].x, 1e-4);
      colour = mix(colour, stops[i].yzw, clamp((aim.y - stops[i - 1].x) / gap, 0.0, 1.0));
    }
    return colour;
  }`;

/** The shader reads eight rows, so the last stop fills what a look leaves free. */
export function skyStops({ stops }: SkyLook): Vector4[] {
  return Array.from({ length: 8 }, (_, i) => {
    const row = stops[Math.min(i, stops.length - 1)] ?? [0, 0, 0, 0];
    return new Vector4(...row);
  });
}

export function createSky(look: SkyLook, clouds: Mesh, time: IUniform<number>) {
  const cloudScene = new Scene();
  cloudScene.attach(clouds);
  const layer = new WebGLRenderTarget(1, 1, { type: HalfFloatType });

  const geometry = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const uniforms = {
    stops: { value: skyStops(look) },
    stars: { value: look.stars },
    time,
    clouds: { value: layer.texture },
    aspect: { value: 1 },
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
      varying vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        vAim = (turn * vec4((unproject * vec4(position.xy, 1.0, 1.0)).xyz, 0.0)).xyz;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      ${SKY_GRADIENT}
      uniform float stars;
      uniform float time;
      uniform sampler2D clouds;
      uniform float aspect;
      varying vec3 vAim;
      varying vec2 vUv;
      vec3 hash(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }
      vec3 noise(vec3 p) {
        vec3 cell = floor(p);
        vec3 f = p - cell;
        f = f * f * (3.0 - 2.0 * f);
        vec2 o = vec2(0.0, 1.0);
        return mix(
          mix(mix(hash(cell), hash(cell + o.yxx), f.x), mix(hash(cell + o.xyx), hash(cell + o.yyx), f.x), f.y),
          mix(mix(hash(cell + o.xxy), hash(cell + o.yxy), f.x), mix(hash(cell + o.xyy), hash(cell + o.yyy), f.x), f.y),
          f.z);
      }
      // Wisps hang on the direction of view, not on the screen, so they stay put when the camera leans.
      vec3 wisps(vec3 aim) {
        return noise(aim * 38.0) * 0.5 + noise(aim * 85.0) * 0.3 + noise(aim * 190.0) * 0.2;
      }
      vec4 cloud(vec3 aim) {
        vec2 round = vec2(1.0 / aspect, 1.0);
        vec3 wisp = wisps(aim);
        vec2 middle = vUv + (wisp.xy - 0.5) * 0.03 * round;
        vec4 sum = vec4(0.0);
        for (int i = 0; i < 14; i++) {
          float turn = float(i) * 2.39996;
          float far = 0.011 * sqrt((float(i) + 0.5) / 14.0);
          sum += texture2D(clouds, middle + far * vec2(cos(turn), sin(turn)) * round);
        }
        sum /= 14.0;
        if (sum.a < 0.002) return vec4(0.0);
        float cover = smoothstep(wisp.z * 0.7, wisp.z * 0.7 + 0.42, sum.a);
        // Low clouds sink into the haze under the island.
        cover *= mix(0.45, 1.0, smoothstep(-0.2, -0.04, aim.y));
        return vec4(sum.rgb / sum.a * (0.96 + 0.24 * wisp.x), cover);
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
        if (place.z > 0.3 * mix(1.0, 0.15, smoothstep(0.02, 0.12, haze))) return vec3(0.0);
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
        vec4 over = cloud(aim);
        gl_FragColor = vec4(mix(colour, over.rgb, over.a), 1.0);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    /** `width` and `height` are the size of the picture the sky is drawn into. */
    setSize(width: number, height: number) {
      layer.setSize(
        Math.max(1, Math.floor(width * CLOUD_SCALE)),
        Math.max(1, Math.floor(height * CLOUD_SCALE)),
      );
      uniforms.aspect.value = width / height;
    },
    /** Draws the clouds for this frame. Call it before the scene is drawn. */
    prepare(renderer: WebGLRenderer, camera: PerspectiveCamera) {
      uniforms.unproject.value.copy(camera.projectionMatrixInverse);
      uniforms.turn.value.copy(camera.matrixWorld);
      renderer.setRenderTarget(layer);
      renderer.setClearColor(0x000000, 0);
      renderer.render(cloudScene, camera);
      renderer.setRenderTarget(null);
    },
    dispose() {
      layer.dispose();
      clouds.geometry.dispose();
      for (const used of [clouds.material].flat()) used.dispose();
    },
  };
}

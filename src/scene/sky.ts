/** The painted sky, its stars and the clouds, which are drawn apart so that their edges can fray. */
import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { Manifest } from "./load-scene";

/** The clouds are soft, so half the picture size is enough for them. */
const CLOUD_SCALE = 0.5;

export function createSky(sky: Manifest["sky"], clouds: Mesh) {
  const stops = Array.from({ length: 8 }, (_, i) => {
    const row = sky.stops[Math.min(i, sky.stops.length - 1)] ?? [0, 0, 0, 0];
    return new Vector4(...row);
  });
  const cloudScene = new Scene();
  cloudScene.attach(clouds);
  const layer = new WebGLRenderTarget(1, 1, { type: HalfFloatType });

  const geometry = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const uniforms = {
    stops: { value: stops },
    stars: { value: sky.stars ? 1 : 0 },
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
      uniform vec4 stops[8];
      uniform float stars;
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
      void main() {
        vec3 aim = normalize(vAim);
        vec3 colour = stops[0].yzw;
        for (int i = 1; i < 8; i++) {
          float gap = max(stops[i].x - stops[i - 1].x, 1e-4);
          colour = mix(colour, stops[i].yzw, clamp((aim.y - stops[i - 1].x) / gap, 0.0, 1.0));
        }
        vec3 cell = aim * 130.0;
        float far = distance(fract(cell), 0.15 + 0.7 * hash(floor(cell)));
        colour += stars * 0.6 * clamp(1.0 - far / 0.085, 0.0, 1.0);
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

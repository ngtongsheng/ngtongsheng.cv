/** The one pass that turns the linear picture into the stills' screen colours, with a faint vignette. */
import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  type Scene,
  ShaderMaterial,
  Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { Manifest } from "./load-scene";

export function createTonePass(
  renderer: WebGLRenderer,
  strip: ImageBitmap,
  tone: Manifest["tone"],
  samples: number,
) {
  const table = new Texture(strip);
  table.flipY = false;
  table.generateMipmaps = false;
  table.minFilter = LinearFilter;
  table.needsUpdate = true;

  let target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples });
  const picture = { value: target.texture };
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      picture,
      table: { value: table },
      size: { value: tone.size },
      low: { value: tone.log2Min },
      high: { value: tone.log2Max },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    // The strip is size tiles side by side: red across a tile, green down, blue picks the tile.
    fragmentShader: `
      uniform sampler2D picture;
      uniform sampler2D table;
      uniform float size;
      uniform float low;
      uniform float high;
      varying vec2 vUv;
      vec3 tile(float blue, vec2 rg) {
        return texture2D(table, vec2((blue * size + rg.x) / (size * size), rg.y / size)).rgb;
      }
      void main() {
        vec3 light = max(texture2D(picture, vUv).rgb, vec3(1e-9));
        vec3 at = clamp((log2(light) - low) / (high - low), 0.0, 1.0) * (size - 1.0);
        float blue = floor(at.b);
        vec3 colour = mix(tile(blue, at.rg + 0.5), tile(min(blue + 1.0, size - 1.0), at.rg + 0.5), at.b - blue);
        vec2 off = vUv - 0.5;
        colour *= 1.0 - 0.07 * dot(off, off);
        // Half a step of noise keeps the smooth sky from banding.
        colour += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(colour, 1.0);
      }`,
  });
  const geometry = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const screen = new Mesh(geometry, material);
  screen.frustumCulled = false;
  const flat = new OrthographicCamera();

  return {
    /** What the scene is drawn into, for compiling its shaders ahead. */
    get target() {
      return target;
    },
    setSize(width: number, height: number, nextSamples: number) {
      if (nextSamples !== target.samples) {
        target.dispose();
        target = new WebGLRenderTarget(1, 1, {
          type: HalfFloatType,
          samples: nextSamples,
        });
        picture.value = target.texture;
      }
      target.setSize(width, height);
    },
    render(scene: Scene, camera: Parameters<WebGLRenderer["render"]>[1]) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, flat);
    },
    dispose() {
      target.dispose();
      table.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

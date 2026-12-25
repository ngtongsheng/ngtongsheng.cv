/**
 * The one pass that turns the linear picture into the stills' screen colours. It also smooths edges, softens what
 * lies far in front of or behind the main group as the stills' lens does, and darkens the corners a little.
 */
import {
  BufferGeometry,
  DepthTexture,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { Manifest } from "./load-scene";

/**
 * Blur radius of the far distance as a share of the picture height: about 2 pixels of 1080 in the cafe's still. A
 * smaller opening or a longer way to the sharp spot blurs less.
 */
const LENS = 0.002;
const LENS_AT = { focus: 17.6, fstop: 2 };

/** The most samples that a picture of light can have on this device, which may be fewer than for screen colours. */
function mostSamples(renderer: WebGLRenderer): number {
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) return 0;
  const counts: unknown = gl.getInternalformatParameter(
    gl.RENDERBUFFER,
    gl.RGBA16F,
    gl.SAMPLES,
  );
  return counts instanceof Int32Array ? Math.max(0, ...counts) : 0;
}

function pictureTarget(samples: number): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples,
    depthTexture: new DepthTexture(1, 1),
  });
}

function release(target: WebGLRenderTarget) {
  target.depthTexture?.dispose();
  target.dispose();
}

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

  const most = mostSamples(renderer);
  let target = pictureTarget(Math.min(samples, most));
  const picture = { value: target.texture };
  const depth = { value: target.depthTexture };
  const screen = { value: new Vector2(1, 1) };
  const lens = { value: 0 };
  const sharp = { value: LENS_AT.focus };
  const range = { value: new Vector2(1, 2) };
  /** How high the picture is where the lens blurs, 0 where it does not. */
  let softHeight = 0;
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      picture,
      depth,
      screen,
      lens,
      sharp,
      range,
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
      uniform sampler2D depth;
      uniform vec2 screen;
      uniform float lens;
      uniform float sharp;
      uniform vec2 range;
      uniform sampler2D table;
      uniform float size;
      uniform float low;
      uniform float high;
      varying vec2 vUv;
      vec3 tile(float blue, vec2 rg) {
        return texture2D(table, vec2((blue * size + rg.x) / (size * size), rg.y / size)).rgb;
      }
      float blurAt(vec2 at) {
        float away = range.x * range.y / (range.y - texture2D(depth, at).r * (range.y - range.x));
        return lens * abs(away - sharp) / away;
      }
      // Bright spots are held back while averaging, or one lit pixel would eat the smooth edge around it.
      vec3 held(vec3 light) {
        return light / (1.0 + max(light.r, max(light.g, light.b)));
      }
      vec3 seen() {
        vec3 plain = texture2D(picture, vUv).rgb;
        if (lens == 0.0) return plain;
        float reach = max(blurAt(vUv), 0.45);
        vec4 sum = vec4(held(plain), 1.0);
        for (int i = 0; i < 10; i++) {
          float far = reach * sqrt((float(i) + 0.5) / 10.0);
          float turn = float(i) * 2.39996;
          vec2 at = vUv + far * vec2(cos(turn), sin(turn)) / screen;
          // A sharp thing in front does not smear over the soft distance behind it.
          float share = smoothstep(far - 1.0, far, max(blurAt(at), 0.45));
          sum += share * vec4(held(texture2D(picture, at).rgb), 1.0);
        }
        vec3 mean = sum.rgb / sum.a;
        return mean / max(1.0 - max(mean.r, max(mean.g, mean.b)), 1e-3);
      }
      void main() {
        vec3 light = max(seen(), vec3(1e-9));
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
  const sheet = new Mesh(geometry, material);
  sheet.frustumCulled = false;
  const flat = new OrthographicCamera();

  return {
    /** What the scene is drawn into, for compiling its shaders ahead. */
    get target() {
      return target;
    },
    /** The picture may be larger than the screen, for smoother edges. `soft` turns the lens blur on. */
    setSize(
      width: number,
      height: number,
      scale: number,
      nextSamples: number,
      soft: boolean,
    ) {
      const allowed = Math.min(nextSamples, most);
      if (allowed !== target.samples) {
        release(target);
        target = pictureTarget(allowed);
        picture.value = target.texture;
        depth.value = target.depthTexture;
      }
      target.setSize(Math.floor(width * scale), Math.floor(height * scale));
      screen.value.set(width, height);
      softHeight = soft ? height : 0;
    },
    /** Metres to what is sharp, and how far open the lens is there. */
    focusOn(focus: number, fstop: number) {
      sharp.value = focus;
      lens.value =
        (softHeight * LENS * LENS_AT.focus * LENS_AT.fstop) / (focus * fstop);
    },
    render(scene: Scene, camera: PerspectiveCamera) {
      range.value.set(camera.near, camera.far);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(sheet, flat);
    },
    dispose() {
      release(target);
      table.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

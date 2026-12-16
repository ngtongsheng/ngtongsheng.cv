import {
  type Camera,
  HalfFloatType,
  type Scene,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { QualityTier } from "./quality";

/** Tilt-shift blur at top and bottom, a warm grade and a soft vignette: the toy-diorama look. */
const miniatureShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader:
    "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse;
    void main(){
      float blur = smoothstep(0.26, 0.56, abs(vUv.y - 0.56)) * 0.0075;
      vec3 sum = texture2D(tDiffuse, vUv).rgb;
      for (int i = 1; i <= 16; i++) {
        float k = float(i) / 16.0, a = float(i) * 2.39996;
        sum += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * sqrt(k) * blur).rgb;
      }
      vec3 c = sum / 17.0;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, 1.1);
      c = mix(c * vec3(0.92, 0.84, 1.02), c * vec3(1.05, 1.0, 0.92), smoothstep(0.05, 0.75, luma));
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * 0.5;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createPostProcessing(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  tier: QualityTier,
) {
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: tier.samples }),
  );
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.2, 0.55, 0.97);
  const miniature = new ShaderPass(miniatureShader);
  const output = new OutputPass();
  const passes = [renderPass, bloom, miniature, output];
  for (const pass of passes) composer.addPass(pass);
  let samples = tier.samples;
  let size = { width: 1, height: 1 };

  return {
    setSize(width: number, height: number) {
      size = { width, height };
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
    },
    apply(next: QualityTier) {
      bloom.enabled = next.bloom;
      miniature.enabled = next.miniature;
      if (next.samples === samples) return;
      samples = next.samples;
      const target = composer.renderTarget1.clone();
      target.samples = samples;
      composer.reset(target);
      composer.setSize(size.width, size.height);
    },
    /**
     * Compiles the scene's programs for the target the scene pass draws into. Compiling for the
     * screen would build tone-mapped variants this pipeline never uses.
     */
    async compile() {
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(composer.readBuffer);
      const compiled = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(previous);
      await compiled;
    },
    /** Draws only the scene pass, off screen: uploads buffers and fills the shadow map. */
    drawScene() {
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(composer.readBuffer);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
    },
    render() {
      composer.render();
    },
    dispose() {
      for (const pass of passes) pass.dispose();
      composer.dispose();
    },
  };
}

export type PostProcessing = ReturnType<typeof createPostProcessing>;

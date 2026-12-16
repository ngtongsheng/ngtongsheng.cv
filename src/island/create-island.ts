import {
  type BufferGeometry,
  Material,
  Mesh,
  PCFShadowMap,
  Points,
  type Scene,
  Texture,
  WebGLRenderer,
} from "three";
import { createPostProcessing } from "./post-processing";
import {
  createQualityGovernor,
  type DeviceHints,
  type QualityTier,
  startingTierIndex,
} from "./quality";
import { createRandom } from "./shapes";
import { lookFor } from "./time-of-day";
import { buildWorld, distanceFor, VIEW } from "./world";
import { yieldToMain } from "./yield-to-main";

export interface IslandOptions {
  reducedMotion: boolean;
  device: DeviceHints;
  /** Local hour, fractional, that sets the look for the whole visit. */
  hour: number;
  /** Aborting stops the build between chunks; the returned promise then rejects. */
  signal?: AbortSignal;
}

export interface Island {
  /** True while an answer streams. The island eases into and out of it over about a second. */
  setAnswering(answering: boolean): void;
  /** Plain text on the cafe sign, capped at 24 characters; null hides the sign. */
  setCafeSign(text: string | null): void;
  dispose(): void;
}

/** With reduced motion the island still drifts, at a fifth of the speed, and ignores the pointer. */
const CALM = 0.2;
const MAX_DELTA = 0.05;

/**
 * Waits, without blocking, until the GPU has finished the frames already queued. Resizing the
 * drawing buffer while frames are queued stalls the main thread for about 200 ms on Apple GPUs.
 */
async function gpuIdle(renderer: WebGLRenderer): Promise<void> {
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) return;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  gl.flush();
  while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED)
    await new Promise((resolve) => setTimeout(resolve, 4));
  gl.deleteSync(fence);
}

function disposeScene(scene: Scene) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Points)) return;
    geometries.add(object.geometry);
    const list: unknown[] = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of list)
      if (material instanceof Material) materials.add(material);
  });
  const textures = new Set<Texture>();
  for (const material of materials) {
    for (const value of Object.values(material))
      if (value instanceof Texture) textures.add(value);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
}

/**
 * Builds the island and starts it on a canvas. Resolves once the first frame has been drawn,
 * with shaders compiled and buffers uploaded, so a fade-in shows warm frames rather than the
 * first-render stall. Rejects when WebGL 2 is unavailable or the signal aborts.
 */
export async function createIsland(
  canvas: HTMLCanvasElement,
  options: IslandOptions,
): Promise<Island> {
  const { signal } = options;
  const governor = createQualityGovernor(startingTierIndex(options.device));
  const world = await buildWorld(
    createRandom(4242),
    governor.tier,
    lookFor(options.hour),
    signal,
  );

  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const post = createPostProcessing(
    renderer,
    world.scene,
    world.camera,
    governor.tier,
  );
  const motion = options.reducedMotion ? CALM : 1;

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    post.setSize(width, height);
    world.camera.aspect = width / height;
    world.camera.updateProjectionMatrix();
  };

  const applyTier = (tier: QualityTier) => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, tier.pixelRatio));
    world.applyTier(tier);
    post.apply(tier);
    resize();
  };
  applyTier(governor.tier);

  const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };
  const onPointerMove = (event: PointerEvent) => {
    pointer.x = event.clientX / window.innerWidth - 0.5;
    pointer.y = event.clientY / window.innerHeight - 0.5;
  };
  if (!options.reducedMotion)
    window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("resize", resize);

  let answering = false;
  let energy = 0;
  let time = 0;
  let last = performance.now();

  const aim = () => {
    const distance = distanceFor(world.camera.aspect);
    world.camera.position.set(
      (VIEW.x + pointer.easedX * 5 + Math.sin(time * 0.12) * 1.2) * distance,
      (VIEW.y - pointer.easedY * 3) * distance,
      VIEW.z * distance,
    );
    world.camera.lookAt(0, VIEW.lookY, 0);
  };

  /** Advances and draws one frame; returns the time since the previous one. */
  const draw = () => {
    const now = performance.now();
    const elapsedMs = now - last;
    last = now;
    const realDelta = Math.min(elapsedMs / 1000, MAX_DELTA);
    // Ease toward the target at one full swing per second, independent of reduced motion.
    energy += Math.max(
      -realDelta,
      Math.min(realDelta, (answering ? 1 : 0) - energy),
    );
    const delta = realDelta * motion;
    time += delta;

    world.update(time, delta, energy);
    pointer.easedX += (pointer.x - pointer.easedX) * 0.04;
    pointer.easedY += (pointer.y - pointer.easedY) * 0.04;
    aim();
    post.render();
    return elapsedMs;
  };

  let disposed = false;
  const stepTo = async (tier: QualityTier) => {
    renderer.setAnimationLoop(null);
    await gpuIdle(renderer);
    if (disposed) return;
    applyTier(tier);
    if (!document.hidden) start();
  };
  const frame = () => {
    const stepped = governor.record(draw());
    if (stepped) void stepTo(stepped);
  };

  const start = () => {
    last = performance.now();
    governor.reset();
    renderer.setAnimationLoop(frame);
  };
  const onVisibility = () => {
    if (document.hidden) renderer.setAnimationLoop(null);
    else start();
  };
  const dispose = () => {
    disposed = true;
    renderer.setAnimationLoop(null);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("resize", resize);
    post.dispose();
    disposeScene(world.scene);
    world.dispose();
    renderer.dispose();
  };

  try {
    // Compiles scene programs in parallel off the main thread where KHR_parallel_shader_compile
    // exists. Then, each in its own task, a hidden scene draw uploads buffers and fills the
    // shadow map, and one hidden frame builds the post-processing programs.
    await post.compile();
    await yieldToMain(signal);
    aim();
    post.drawScene();
    await yieldToMain(signal);
    draw();
    signal?.throwIfAborted();
  } catch (error) {
    dispose();
    throw error;
  }

  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) start();

  return {
    setAnswering(next) {
      answering = next;
    },
    setCafeSign: world.setCafeSign,
    dispose,
  };
}

/** Builds the corner from its exported files, runs it on a canvas and adds the rest of the island as it arrives. */
import {
  type BufferGeometry,
  Group,
  Material,
  Mesh,
  type Object3D,
  PCFShadowMap,
  Points,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import {
  createQualityGovernor,
  type DeviceHints,
  type QualityTier,
  startingTierIndex,
} from "@/island/quality";
import { yieldToMain } from "@/island/yield-to-main";
import { createLampGlows } from "./atmosphere";
import { colourTexture } from "./baked-materials";
import { createCafeSign } from "./cafe-sign";
import { createCamera, viewNamed } from "./camera";
import type { Cast } from "./characters/cast";
import { loadCast } from "./characters/load-characters";
import { loadRoad } from "./characters/ride";
import { buildSet, type IslandSet } from "./island-sets";
import { loadScene, lookForHour, SET_NAMES } from "./load-scene";
import { createMovers } from "./movers";
import { createClouds } from "./sky/clouds";
import { loadSky } from "./sky/load-sky";
import { createSky } from "./sky/sky";
import { skyLooks } from "./sky/sky-looks";
import { createSmoke } from "./sky/smoke";
import { createSpecks } from "./sky/specks";
import { dressStaticParts, nodeNamed } from "./static-parts";
import { reflections } from "./surroundings";
import { createTonePass } from "./tone-pass";
import { createFalls } from "./water/falls";
import { createWater } from "./water/pond";

export interface SceneOptions {
  reducedMotion: boolean;
  device: DeviceHints;
  /** Local hour, fractional, that sets the look for the whole visit. */
  hour: number;
  /** A camera of the layout; null or an unknown name shows the cafe. */
  view: string | null;
  /** Aborting stops the load; the returned promise then rejects. */
  signal?: AbortSignal;
}

export interface CornerScene {
  /** True while an answer streams: the rider revs and the lamps brighten. */
  setAnswering(answering: boolean): void;
  /** Plain text on the cafe sign, capped at 24 characters; null shows the cafe's own name. */
  setCafeSign(text: string | null): void;
  dispose(): void;
}

/** With reduced motion things still drift, at a fifth of the speed, and the pointer is ignored. */
const CALM = 0.2;
const MAX_DELTA = 0.05;
/** On the best tier the picture is drawn at least this fine per CSS pixel, for calm edges on plain screens. */
const FINE = 1.5;

/** Waits for queued frames: resizing the drawing buffer under them stalls Apple GPUs. */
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

function disposeAll(scene: Scene) {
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
 * Resolves once the first frame has been drawn, with shaders compiled and buffers uploaded.
 * Rejects when WebGL 2 is unavailable, a file cannot be read or the signal aborts.
 */
export async function createScene(
  canvas: HTMLCanvasElement,
  options: SceneOptions,
): Promise<CornerScene> {
  const { signal } = options;
  const look = lookForHour(options.hour);
  const [files, { road, streetLamps }] = await Promise.all([
    loadScene(look, signal),
    loadRoad(signal),
  ]);
  const { manifest, model } = files;
  const governor = createQualityGovernor(startingTierIndex(options.device));

  const textures = {
    solid: colourTexture(files.solid),
    ground: colourTexture(files.ground),
    movers: colourTexture(files.movers),
  };
  const time = { value: 0 };
  const viewHeight = { value: 1 };
  const parts = dressStaticParts(
    model,
    manifest,
    manifest.glows,
    files.tints,
    textures,
    time,
  );
  const movers = createMovers({
    model,
    manifest,
    colours: textures.movers,
    road,
    streetLamps,
  });
  movers.shade(model);
  const sign = await createCafeSign(nodeNamed(model, "cafe-sign"));
  signal?.throwIfAborted();

  const skyLook = skyLooks[look];
  const sky = createSky(skyLook, time);
  const lampGlows = createLampGlows(model, manifest.glows, viewHeight);
  const specks = createSpecks(skyLook.specks, time, viewHeight);
  const scene = new Scene();
  scene.add(sky.mesh, model, movers.lights, lampGlows.points, specks.group);

  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const around = reflections(
    renderer,
    files.surroundings,
    manifest.encoding.range,
  );
  scene.environment = around.texture;

  const from = viewNamed(options.view);
  const tone = createTonePass(
    renderer,
    files.tone,
    manifest.tone,
    governor.tier.samples,
    from,
  );
  const view = createCamera(from);
  const sets: IslandSet[] = [];

  let tier = governor.tier;
  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const ratio = renderer.getPixelRatio();
    const scale = tier.name === "high" ? Math.max(1, FINE / ratio) : 1;
    viewHeight.value = Math.floor(height * ratio * scale);
    tone.setSize(
      Math.floor(width * ratio),
      Math.floor(height * ratio),
      scale,
      tier.samples,
      tier.miniature,
    );
    view.resize(width / height);
  };
  const applyTier = (next: QualityTier) => {
    tier = next;
    // Read by scripts/scene-shot.mjs: the governor steps down without a sound.
    canvas.dataset.tier = tier.name;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, tier.pixelRatio));
    movers.setShadowSize(tier.shadowMapSize);
    for (const halo of [lampGlows, ...sets.map((set) => set.halo)])
      halo.points.visible = tier.bloom;
    specks.setFoliage(tier.foliage);
    resize();
  };
  applyTier(tier);

  const motion = options.reducedMotion ? CALM : 1;
  const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };
  const onPointerMove = (event: PointerEvent) => {
    pointer.x = event.clientX / window.innerWidth - 0.5;
    pointer.y = event.clientY / window.innerHeight - 0.5;
  };
  if (!options.reducedMotion)
    window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("resize", resize);

  let cast: Cast | null = null;
  /** The clouds and the water, falls included. */
  const outdoors: { dispose(): void }[] = [];
  let answering = false;
  let energy = 0;
  let last = performance.now();

  /** Advances and draws one frame; returns the time since the previous one. */
  const draw = () => {
    const now = performance.now();
    const elapsedMs = now - last;
    last = now;
    const realDelta = Math.min(elapsedMs / 1000, MAX_DELTA);
    // Eases toward the target at one full swing per second, independent of reduced motion.
    energy += Math.max(
      -realDelta,
      Math.min(realDelta, (answering ? 1 : 0) - energy),
    );
    const delta = realDelta * motion;
    time.value += delta;
    const t = time.value;

    movers.update(t, delta, energy, view.target);
    cast?.update(t);
    const lift = 1 + energy * 0.4;
    const halo = 0.17 * (1 + energy * 1.8) * (1 + 0.04 * Math.sin(t * 6.1));
    for (const { glows, strength: bloom } of [
      { glows: parts.glows, strength: lampGlows.strength },
      ...sets.map((set) => ({ glows: set.glows, strength: set.halo.strength })),
    ]) {
      bloom.value = halo;
      for (const [i, { material, strength }] of glows.entries()) {
        const flicker =
          0.035 * Math.sin(t * (5.3 + i) + i * 2) +
          0.025 * Math.sin(t * (11.7 + i * 1.9));
        material.color.setScalar(strength * lift * (1 + flicker));
      }
    }
    for (const { turning } of sets) turning.update(delta, energy);
    pointer.easedX += (pointer.x - pointer.easedX) * 0.04;
    pointer.easedY += (pointer.y - pointer.easedY) * 0.04;
    view.aim(pointer.easedX, pointer.easedY);
    sky.aim(view.camera);
    tone.render(scene, view.camera);
    return elapsedMs;
  };

  let disposed = false;
  const stepTo = async (next: QualityTier) => {
    renderer.setAnimationLoop(null);
    await gpuIdle(renderer);
    if (disposed) return;
    applyTier(next);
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
    tone.dispose();
    around.dispose();
    movers.dispose();
    for (const part of outdoors) part.dispose();
    for (const set of sets) set.dispose();
    disposeAll(scene);
    // These two sit in shader uniforms, which the walk over materials does not reach.
    textures.solid.dispose();
    textures.ground.dispose();
    for (const image of [
      files.solid,
      files.ground,
      files.movers,
      files.surroundings,
      files.tone,
    ])
      image.close();
    renderer.dispose();
  };

  /** Off the main thread where the browser can, for the target the scene is drawn into. */
  const compile = async (object: Object3D) => {
    renderer.setRenderTarget(tone.target);
    const compiled = renderer.compileAsync(object, view.camera, scene);
    renderer.setRenderTarget(null);
    await compiled;
  };
  const addSet = async (name: string) => {
    const set = await buildSet(
      name,
      look,
      manifest.glows,
      { time, viewHeight },
      signal,
    );
    if (!set) return;
    set.halo.points.visible = tier.bloom;
    movers.shade(set.group);
    if (!disposed) await compile(set.group);
    // Added either way, so that a scene that ended meanwhile frees it with everything else.
    scene.add(set.group);
    sets.push(set);
    if (disposed) {
      set.dispose();
      disposeAll(scene);
    }
  };
  /** One after the other, so that no frame has to take in more than one of them. */
  const addSets = async () => {
    for (const name of SET_NAMES) {
      try {
        await addSet(name);
      } catch (error) {
        if (disposed || signal?.aborted) return;
        // The island stays usable without this part.
        console.error(`The part ${name} of the island is broken`, error);
      }
    }
  };

  try {
    await compile(scene);
    await yieldToMain(signal);
    draw();
    signal?.throwIfAborted();
  } catch (error) {
    dispose();
    throw error;
  }

  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) start();
  void addSets();

  /** The corner is on screen by now; the characters join when their files and shaders are ready. */
  const admitCast = async () => {
    const loaded = await loadCast(manifest, signal);
    if (!loaded || disposed) return;
    await compile(loaded.group);
    if (disposed) return;
    scene.add(loaded.group);
    cast = loaded;
  };
  void admitCast();

  const admitOutdoors = async () => {
    const loaded = await loadSky(signal);
    if (!loaded) return;
    if (disposed) {
      loaded.clouds.sheet.close();
      loaded.water.ripples.close();
      return;
    }
    // The moon goes by the same name.
    const sun = manifest.lights.find(({ name }) => name === "sun");
    const direction = new Vector3().fromArray(
      sun?.type === "directional" ? sun.direction : [0, -1, 0],
    );
    const clouds = createClouds(
      loaded.clouds,
      skyLook,
      direction,
      from.eye,
      Math.min(...loaded.falls.ends.map(({ lip }) => lip.distanceTo(from.eye))),
      time,
    );
    const water = createWater(
      loaded.water,
      skyLook,
      direction,
      streetLamps,
      time,
    );
    outdoors.push(clouds, water);
    const falls = createFalls(
      loaded.falls,
      skyLook,
      water.uniforms,
      { texture: clouds.texture, rows: loaded.clouds.rows },
      time,
    );
    const smoke = createSmoke(
      { texture: clouds.texture, rows: loaded.clouds.rows },
      skyLook.smoke,
      time,
    );
    const group = new Group().add(clouds.group, water.group, falls, smoke);
    await compile(group);
    // Added either way, so that a scene that ended meanwhile frees it with everything else.
    scene.add(group);
    if (disposed) disposeAll(scene);
  };
  void admitOutdoors();

  return {
    setAnswering(next) {
      answering = next;
    },
    setCafeSign: sign.set,
    dispose,
  };
}

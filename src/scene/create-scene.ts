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
import { createLampGlows } from "./atmosphere";
import { colourTexture } from "./baked-materials";
import { createCafeSign } from "./cafe-sign";
import { createCamera, isViewName, type ViewName } from "./camera";
import type { Cast } from "./characters/cast";
import { loadCast } from "./characters/load-characters";
import { lookHabits } from "./characters/look-habits";
import { loadRoad } from "./characters/ride";
import { createTour, FADE, OPENING } from "./glide";
import { buildSet, type IslandSet } from "./island-sets";
import { loadScene, lookForHour, SET_NAMES } from "./load-scene";
import { createMovers } from "./movers";
import {
  createQualityGovernor,
  type DeviceHints,
  fileKindFor,
  type QualityTier,
  qualityPlan,
} from "./quality";
import { createKeyboardGuard } from "./screen-keyboard";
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
import { yieldToMain } from "./yield-to-main";

export interface SceneOptions {
  reducedMotion: boolean;
  device: DeviceHints;
  /** Local hour, fractional, that sets the look for the whole visit. */
  hour: number;
  /** A camera of the layout to start at rest on, the cafe's for an unknown name. Null plays the opening. */
  start: string | null;
  /** Aborting stops the load; the returned promise then rejects. */
  signal?: AbortSignal;
}

export interface CornerScene {
  /** True while an answer streams: the rider revs and the lamps brighten. */
  setAnswering(answering: boolean): void;
  /** Plain text on the cafe sign, capped at 24 characters; null shows the cafe's own name. */
  setCafeSign(text: string | null): void;
  /** Glides to a camera of the layout, once the island is whole and no glide is running. Unknown names change nothing. */
  show(view: string): void;
  dispose(): void;
}

/** With reduced motion things still drift, at a fifth of the speed, and the pointer is ignored. */
const CALM = 0.2;
const MAX_DELTA = 0.05;
/** The approved still of the corner, and where the opening ends. */
const CAFE: ViewName = "cafe";
/** How long the picture waits for the whole island before it starts at the cafe instead. */
const OPENING_PATIENCE_MS = 12_000;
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

/** True when the work ends in time and well. Rejects when the signal aborts. */
async function endsInTime(
  work: Promise<boolean>,
  patienceMs: number,
  signal?: AbortSignal,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<boolean>((resolve, reject) => {
    timer = setTimeout(() => resolve(false), patienceMs);
    signal?.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
  try {
    return await Promise.race([work, tooLate]);
  } finally {
    clearTimeout(timer);
  }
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
 * Resolves once the first frame has been drawn, with shaders compiled and buffers uploaded. With the opening that is
 * the whole island, or the cafe if the rest of the island takes too long. Without it the rest joins later.
 * Rejects when WebGL 2 is unavailable, a file cannot be read or the signal aborts.
 */
export async function createScene(
  canvas: HTMLCanvasElement,
  options: SceneOptions,
): Promise<CornerScene> {
  const { signal } = options;
  const look = lookForHour(options.hour);
  const fileKind = fileKindFor(options.device);
  const [files, { road, streetLamps }] = await Promise.all([
    loadScene(look, fileKind, signal),
    loadRoad(signal),
  ]);
  const { manifest, model } = files;
  const governor = createQualityGovernor(qualityPlan(options.device));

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
  // The moon goes by the same name.
  const sun = manifest.lights.find(({ name }) => name === "sun");
  const sunlight = new Vector3().fromArray(
    sun?.type === "directional" ? sun.direction : [0, -1, 0],
  );
  const sky = createSky(skyLook, sunlight, time);
  const lampGlows = createLampGlows(model, manifest.glows, viewHeight);
  const specks = createSpecks(skyLook.specks, time, viewHeight);
  const scene = new Scene();
  scene.add(sky.mesh, model, movers.lights, lampGlows.points, specks.group);

  await yieldToMain(signal);
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Filtering the reflections blocks for about 150 ms on a desktop, so it is a task of its own.
  let around: ReturnType<typeof reflections> | undefined;
  try {
    await yieldToMain(signal);
    around = reflections(
      renderer,
      files.surroundings,
      manifest.encoding.range,
      lookHabits[look].moonlit,
    );
    await yieldToMain(signal);
  } catch (error) {
    around?.dispose();
    renderer.dispose();
    throw error;
  }
  scene.environment = around.texture;

  const { reducedMotion, start: named } = options;
  const start = named !== null && isViewName(named) ? named : CAFE;
  /** The rest of the island is still being put together for the opening, unseen. */
  let preparing = named === null;
  /** Parts of the island are still missing: a glide would lead to a gap. */
  let arriving = true;
  let tour = createTour(preparing ? "wide" : start, { reducedMotion });
  let aspect = 1;
  let fade: Animation | null = null;
  const tone = createTonePass(
    renderer,
    files.tone,
    manifest.tone,
    governor.tier.samples,
  );
  const { camera, aim } = createCamera();
  const sets: IslandSet[] = [];

  let tier = governor.tier;
  const keyboard = createKeyboardGuard(options.device.coarsePointer);
  let width = 0;
  let height = 0;
  /** Reads the size of the page. True when the picture has to change with it. */
  const measure = () => {
    const before = { width, height };
    canvas.style.height = "";
    const room = canvas.clientHeight;
    width = canvas.clientWidth;
    height = keyboard.heightFor(
      width,
      room,
      document.activeElement instanceof HTMLInputElement,
    );
    if (height > room) canvas.style.height = `${height}px`;
    return width !== before.width || height !== before.height;
  };
  const resize = () => {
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
    aspect = width / height;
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
  measure();
  applyTier(tier);
  const onResize = () => {
    if (measure()) resize();
  };

  const motion = reducedMotion ? CALM : 1;
  const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };
  const onPointerMove = (event: PointerEvent) => {
    pointer.x = event.clientX / window.innerWidth - 0.5;
    pointer.y = event.clientY / window.innerHeight - 0.5;
  };
  if (!reducedMotion) window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("resize", onResize);

  let cast: Cast | null = null;
  let clouds: ReturnType<typeof createClouds> | null = null;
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

    const wasLeaving = tour.leaving();
    if (!arriving) tour.advance(realDelta);
    if (tour.leaving() !== wasLeaving) {
      const next = canvas.animate(
        { opacity: wasLeaving ? [0, 1] : [1, 0] },
        { duration: FADE * 1000, fill: "forwards" },
      );
      fade?.cancel();
      fade = next;
    }
    const shot = tour.shot(aspect);

    // Unseen frames must not use up any of the ride.
    movers.update(t, preparing ? 0 : delta, energy, shot.target);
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
    const lean = tour.lean();
    aim(shot, aspect, pointer.easedX * lean, pointer.easedY * lean);
    sky.aim(camera);
    clouds?.sort(shot.eye);
    tone.focusOn(shot.focus, shot.fstop);
    tone.render(scene, camera);
    return elapsedMs;
  };

  let disposed = false;
  const stepTo = async (next: QualityTier) => {
    renderer.setAnimationLoop(null);
    await gpuIdle(renderer);
    if (disposed) return;
    applyTier(next);
    if (!document.hidden) run();
  };
  const frame = () => {
    const elapsedMs = draw();
    // Taking in the rest of the island slows any device down for a while and says nothing about the time after it.
    if (arriving) return governor.reset();
    const stepped = governor.record(elapsedMs);
    if (stepped) void stepTo(stepped);
  };
  const run = () => {
    last = performance.now();
    governor.reset();
    renderer.setAnimationLoop(frame);
  };
  const onVisibility = () => {
    if (document.hidden) renderer.setAnimationLoop(null);
    else run();
  };
  const dispose = () => {
    disposed = true;
    renderer.setAnimationLoop(null);
    fade?.cancel();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("resize", onResize);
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
    const compiled = renderer.compileAsync(object, camera, scene);
    renderer.setRenderTarget(null);
    await compiled;
  };
  const addSet = async (name: string) => {
    const set = await buildSet(
      name,
      look,
      fileKind,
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
  /** One after the other, so that no frame has to take in more than one of them. True when none is broken. */
  const addSets = async () => {
    let whole = true;
    for (const name of SET_NAMES) {
      try {
        await addSet(name);
        // Nobody sees this frame: it hands the set to the graphics card before the next one comes.
        if (preparing && !disposed) draw();
      } catch (error) {
        if (disposed || signal?.aborted) return false;
        // The island stays usable without this part.
        console.error(`The part ${name} of the island is broken`, error);
        whole = false;
      }
    }
    return whole;
  };

  /** The characters join when their files and shaders are ready. */
  const admitCast = async () => {
    const loaded = await loadCast(manifest, signal);
    if (!loaded || disposed) return;
    await compile(loaded.group);
    if (disposed) return;
    scene.add(loaded.group);
    cast = loaded;
  };

  const admitOutdoors = async () => {
    const loaded = await loadSky(signal);
    if (!loaded) return;
    if (disposed) {
      loaded.clouds.sheet.close();
      loaded.water.ripples.close();
      return;
    }
    clouds = createClouds(
      loaded.clouds,
      skyLook,
      sunlight,
      loaded.falls.ends.map(({ lip }) => lip),
      time,
    );
    const water = createWater(
      loaded.water,
      skyLook,
      sunlight,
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

  const admitRest = async () => {
    const [whole] = await Promise.all([
      addSets(),
      admitCast(),
      admitOutdoors(),
    ]);
    return whole;
  };

  try {
    await compile(scene);
    // Handing a picture to the graphics card takes tens of milliseconds, so the first frame does not take them all.
    for (const texture of Object.values(textures)) {
      await yieldToMain(signal);
      renderer.initTexture(texture);
    }
    await yieldToMain(signal);
    draw();
    signal?.throwIfAborted();
    const rest = admitRest().finally(() => {
      arriving = false;
    });
    if (preparing) {
      const whole = await endsInTime(rest, OPENING_PATIENCE_MS, signal);
      signal?.throwIfAborted();
      preparing = false;
      tour = whole
        ? createTour("wide", { opening: CAFE, reducedMotion })
        : createTour(CAFE, { reducedMotion });
      if (whole && !reducedMotion) movers.driveIn(OPENING.rest + OPENING.glide);
      draw();
    }
  } catch (error) {
    dispose();
    throw error;
  }

  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) run();

  return {
    setAnswering(next) {
      answering = next;
    },
    setCafeSign: sign.set,
    show(view) {
      if (isViewName(view)) tour.show(view);
    },
    dispose,
  };
}

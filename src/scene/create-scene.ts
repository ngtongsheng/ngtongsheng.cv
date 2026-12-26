/** Builds the corner from its exported files, runs it on a canvas and adds the rest of the island as it arrives. */
// First, before the modules below make their schemas.
import "./zod-without-eval";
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
import { createCamera, isViewName, restingShot } from "./camera";
import type { Cast } from "./characters/cast";
import { loadCast } from "./characters/load-characters";
import { lookHabits } from "./characters/look-habits";
import { islandRoad } from "./characters/ride";
import { eased } from "./characters/rider-rig";
import { listenForGestures } from "./island-gestures";
import { buildSet, type IslandSet } from "./island-sets";
import { loadScene, lookForHour, SET_NAMES } from "./load-scene";
import { createMovers } from "./movers";
import { createOrbit, type ZoomLimit } from "./orbit";
import type { Play } from "./play/play";
import {
  createQualityGovernor,
  type DeviceHints,
  fileKindFor,
  type QualityTier,
  qualityPlan,
} from "./quality";
import { createKeyboardGuard } from "./screen-keyboard";
import { picturedPart, replacePicture, sharpenParts } from "./sharp-pictures";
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
  /** A camera of the layout to rest on. Null and unknown names circle the island. */
  start: string | null;
  /** Told after every zoom, by button or gesture, whether an end of the range is reached. */
  onZoomLimit(limit: ZoomLimit): void;
  /** Told when play ends by itself, because it could not be loaded. */
  onPlayEnd(): void;
  /** Aborting stops the load; the returned promise then rejects. */
  signal?: AbortSignal;
}

export interface CornerScene {
  /** True while an answer streams: the rider revs and the lamps brighten. */
  setAnswering(answering: boolean): void;
  /** Plain text on the cafe sign, capped at 24 characters; null shows the cafe's own name. */
  setCafeSign(text: string | null): void;
  /** Nearer for positive steps, toward what the camera looks at. Nine steps go all the way. */
  zoomBy(steps: number): void;
  /** Takes the camera round the island, counter-clockwise from above for positive angles. */
  turnBy(radians: number): void;
  /** Loads the pictures for looking from close by, once. The first zoom in does it too. */
  sharpen(): void;
  /** Hands the rider to the visitor, with the camera behind him, as soon as everything for it is there. */
  play(): void;
  /** Lets the rider find the way to his lane by himself until the visitor steers again. */
  backToRoad(): void;
  /** Back to the orbit, and the rider back to his lap. */
  stopPlaying(): void;
  dispose(): void;
}

/** With reduced motion things still drift, at a fifth of the speed, and the pointer is ignored. */
const CALM = 0.2;
const MAX_DELTA = 0.05;
/** Per second: how quickly the rider's lap goes over to its calm speed after play, and back. */
const CALMING = 2;
/** Milliseconds until the camera is about where the first gesture sent it, which decides what gets sharp first. */
const ON_THE_WAY = 300;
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
 * Resolves once the first frame has been drawn, with shaders compiled and buffers uploaded: the whole island, however
 * long it takes. At a fixed camera that is the cafe corner, and the rest joins later.
 * Rejects when WebGL 2 is unavailable, a file of the corner or the land cannot be read or the signal aborts.
 */
export async function createScene(
  canvas: HTMLCanvasElement,
  options: SceneOptions,
): Promise<CornerScene> {
  const { signal } = options;
  const look = lookForHour(options.hour);
  const fileKind = fileKindFor(options.device);
  const files = await loadScene(look, fileKind, signal);
  const { road, streetLamps } = islandRoad();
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
    reducedMotion: options.reducedMotion,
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
  const fixed = named !== null && isViewName(named) ? named : null;
  const orbit = createOrbit({
    reducedMotion,
    onZoomLimit(limit) {
      if (limit !== "out") sharpen();
      options.onZoomLimit(limit);
    },
  });
  let gestures: ReturnType<typeof listenForGestures> | null = null;
  /** Loaded with the first press of the play button, and kept. */
  let loadingPlay: Promise<Play> | null = null;
  let play: Play | null = null;
  /** From the press of the play button until leaving, also while it still loads. */
  let playing = false;
  /** The island is still being put together, unseen. */
  let preparing = fixed === null;
  /** Parts of the island are still missing. */
  let arriving = true;
  /** Sharp pictures are taking the place of the soft ones. */
  let sharpening = false;
  let aspect = 1;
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
  /** The same for the rider on his lap, who is as fast as ever while the visitor is with him. */
  let riding = motion;
  const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };
  const onPointerMove = (event: PointerEvent) => {
    // A finger only touches the island to move it, and a drag must not pull the camera two ways.
    if (event.pointerType === "touch" || playing || gestures?.moving()) return;
    pointer.x = event.clientX / window.innerWidth - 0.5;
    pointer.y = event.clientY / window.innerHeight - 0.5;
  };
  if (!reducedMotion) window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("resize", onResize);

  let cast: Cast | null = null;
  let clouds: ReturnType<typeof createClouds> | null = null;
  let falls: ReturnType<typeof createFalls> | null = null;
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

    if (!preparing && !play?.near) orbit.advance(realDelta);
    const resting = fixed ? restingShot(fixed, aspect) : orbit.shot(aspect);
    play?.drive(realDelta, movers.riderPose, cast?.bodies);
    const driven = play?.pose ?? null;
    if (driven) riding = 1;
    riding += ((playing ? 1 : motion) - riding) * eased(realDelta, CALMING);
    // Unseen frames must not use up any of the ride.
    const ridden = preparing ? 0 : realDelta * (driven ? 1 : riding);
    const focus = playing ? movers.riderPose.position : resting.target;
    movers.update(t, ridden, energy, focus, driven, playing ? 0 : energy);
    play?.follow(realDelta, movers.riderPose);
    const shot = play?.shot(resting, aspect) ?? resting;

    // Neighbours notice him while the visitor is with him, and on his way back.
    const { position, heading } = movers.riderPose;
    const visitor =
      playing || driven ? { x: position.x, z: position.z, heading } : null;
    cast?.update(t, visitor, realDelta);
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
    aim(shot, aspect, pointer.easedX, pointer.easedY);
    sky.aim(camera);
    if (clouds) falls?.sort(clouds.sort(shot.eye));
    tone.focusOn(shot.focus, shot.fstop);
    tone.render(scene, camera);
    return elapsedMs;
  };

  let disposed = false;
  const ended = new AbortController();
  const stepTo = async (next: QualityTier) => {
    renderer.setAnimationLoop(null);
    await gpuIdle(renderer);
    if (disposed) return;
    applyTier(next);
    if (!document.hidden) run();
  };
  const frame = () => {
    const elapsedMs = draw();
    // Taking in the rest of the island or sharp pictures slows any device down for a while and says nothing about the time
    // after it. Whoever drives would feel it, though.
    if (arriving || (sharpening && !playing)) return governor.reset();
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
    play?.leave();
    delete canvas.dataset.playing;
    ended.abort();
    renderer.setAnimationLoop(null);
    gestures?.dispose();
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
    for (const { image } of Object.values(textures)) image.close();
    files.surroundings.close();
    files.tone.close();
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
    if (!set) return false;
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
    return true;
  };
  /** One after the other, so that no frame has to take in more than one of them. True when the land is there. */
  const addSets = async () => {
    let landed = false;
    for (const name of SET_NAMES) {
      try {
        const added = await addSet(name);
        if (name === "land") landed = added;
        // Nobody sees this frame: it hands the set to the graphics card before the next one comes.
        if (preparing && !disposed) draw();
      } catch (error) {
        if (disposed || signal?.aborted) return false;
        // The island stays usable without this part.
        console.error(`The part ${name} of the island is broken`, error);
      }
    }
    return landed;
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
    falls = createFalls(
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
    const group = new Group().add(
      clouds.group,
      water.group,
      falls.group,
      smoke,
    );
    await compile(group);
    // Added either way, so that a scene that ended meanwhile frees it with everything else.
    scene.add(group);
    if (disposed) disposeAll(scene);
  };

  const admitRest = async () => {
    const [landed] = await Promise.all([
      addSets(),
      admitCast(),
      admitOutdoors(),
    ]);
    return landed;
  };

  // Read by scripts/scene-shot.mjs.
  canvas.dataset.pictures = "soft";
  let asked = false;
  const sharpen = () => {
    if (asked) return;
    asked = true;
    sharpening = true;
    const corner = (["solid", "ground", "movers"] as const).flatMap((name) => {
      const sharp = files.sharp[name];
      return sharp ? [{ texture: textures[name], sharp }] : [];
    });
    void new Promise((resolve) => setTimeout(resolve, ON_THE_WAY))
      .then(() =>
        sharpenParts(
          [picturedPart(model, corner), ...sets.map((set) => set.pictured)],
          {
            target: () =>
              playing ? movers.riderPose.position : orbit.shot(aspect).target,
            replace: (texture, image) =>
              replacePicture(renderer, texture, image, ended.signal),
            signal: ended.signal,
          },
        ),
      )
      .then(() => {
        sharpening = false;
        canvas.dataset.pictures = "sharp";
      });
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
      const landed = await rest;
      signal?.throwIfAborted();
      if (!landed) throw new Error("The land of the island is missing");
      preparing = false;
      draw();
    } else {
      // Nobody can zoom there, and most fixed cameras stand close.
      void rest.then(sharpen);
    }
  } catch (error) {
    dispose();
    throw error;
  }

  if (!fixed) gestures = listenForGestures(canvas, orbit);

  const stopPlaying = () => {
    if (!playing) return;
    playing = false;
    if (canvas.dataset.playing !== undefined) orbit.resume();
    play?.leave();
    delete canvas.dataset.playing;
    gestures ??= listenForGestures(canvas, orbit);
  };
  const startPlaying = async () => {
    if (playing || disposed || fixed) return;
    playing = true;
    pointer.x = pointer.y = 0;
    sharpen();
    try {
      loadingPlay ??= import("./play/play").then(({ loadPlay }) =>
        loadPlay(canvas, reducedMotion, look, ended.signal),
      );
      play = await loadingPlay;
      movers.shadeBy(play.sunAt);
    } catch (error) {
      // The next press tries again.
      loadingPlay = null;
      if (disposed) return;
      console.error("Play could not start", error);
      if (playing) options.onPlayEnd();
      return stopPlaying();
    }
    if (!playing || disposed) return;
    gestures?.dispose();
    gestures = null;
    // A drag that was under way has no end of its own any more.
    orbit.hold(false);
    play.enter(movers.riderPose);
    // Read by scripts/scene-shot.mjs.
    canvas.dataset.playing = "";
  };
  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) run();

  return {
    setAnswering(next) {
      answering = next;
    },
    setCafeSign: sign.set,
    zoomBy(steps) {
      orbit.zoomBy(steps);
    },
    turnBy(radians) {
      orbit.turnBy(radians);
    },
    sharpen,
    play() {
      void startPlaying();
    },
    backToRoad() {
      play?.goHome();
    },
    stopPlaying,
    dispose,
  };
}

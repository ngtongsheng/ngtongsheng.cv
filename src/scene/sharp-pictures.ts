/** Puts sharp pictures in the place of the soft ones that the first download brings. */
import {
  Box2,
  Mesh,
  type Object3D,
  Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";
import { colourTexture } from "./baked-materials";
import { picture } from "./load-scene";

/** A picture on the island and the file that holds the same one twice as wide. */
export interface SoftPicture {
  texture: Texture<ImageBitmap>;
  sharp: string;
}

/** The pictures of one set. */
export interface PicturedPart {
  pictures: readonly SoftPicture[];
  /** About how many metres it is from a place to the nearest point of the set. */
  distanceTo(place: Vector3): number;
}

/** Pixels that go to the graphics card in one frame. A picture of 4096 x 4096 at once would hold it up for 40 ms. */
const STRIP = 4096 * 512;
/** One point in this many is enough to tell which set is nearer. All of them would hold up a frame. */
const SAMPLED = 16;

export function picturedPart(
  model: Object3D,
  pictures: readonly SoftPicture[],
): PicturedPart {
  // The land is below every place, so its ground says nothing about what stands near.
  const mesh = ["solid", "ground"]
    .map((name) => model.getObjectByName(name))
    .find((node) => node instanceof Mesh);
  return {
    pictures,
    distanceTo(place) {
      if (!mesh) return Number.POSITIVE_INFINITY;
      // Sets are spread over the island and enclose each other, so a box or a middle would not tell.
      const points = mesh.geometry.getAttribute("position");
      const from = mesh.worldToLocal(place.clone());
      const point = new Vector3();
      let nearest = Number.POSITIVE_INFINITY;
      for (let i = 0; i < points.count; i += SAMPLED)
        nearest = Math.min(
          nearest,
          point.fromBufferAttribute(points, i).distanceToSquared(from),
        );
      return Math.sqrt(nearest) * mesh.matrixWorld.getMaxScaleOnAxis();
    },
  };
}

const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Hands the picture to the graphics card in strips, one per frame, and then lets the texture change over to it at once.
 * Every material that uses the texture follows.
 */
export async function replacePicture(
  renderer: WebGLRenderer,
  texture: Texture<ImageBitmap>,
  image: ImageBitmap,
  signal: AbortSignal,
): Promise<void> {
  const sharp = colourTexture(image);
  // Room only: the strips bring the pixels, the last one also the smaller sizes.
  sharp.source.dataReady = false;
  const strips = new Texture(image);
  const rows = Math.ceil(STRIP / image.width);
  for (let top = 0; top < image.height; top += rows) {
    await nextFrame();
    if (signal.aborted) {
      sharp.dispose();
      image.close();
      return;
    }
    if (top === 0) renderer.initTexture(sharp);
    const bottom = Math.min(top + rows, image.height);
    sharp.mipmapsAutoUpdate = bottom === image.height;
    renderer.copyTextureToTexture(
      strips,
      sharp,
      new Box2(new Vector2(0, top), new Vector2(image.width, bottom)),
      new Vector2(0, top),
    );
  }
  const soft = texture.image;
  // Textures of one source share what is on the card, so this sends nothing again.
  texture.dispose();
  texture.source = sharp.source;
  renderer.initTexture(texture);
  sharp.dispose();
  soft.close();
}

/** Set by set, nearest to the target first, one picture at a time. A picture that cannot be had stays soft. */
export async function sharpenParts(
  parts: readonly PicturedPart[],
  {
    target,
    replace,
    signal,
  }: {
    /** What the camera looks at now. */
    target(): Vector3;
    /** Puts the sharp picture into the texture and frees the soft one. From here on the sharp one is its to free. */
    replace(texture: Texture<ImageBitmap>, sharp: ImageBitmap): Promise<void>;
    signal: AbortSignal;
  },
): Promise<void> {
  const left = [...parts];
  while (left.length > 0) {
    const place = target();
    const away = new Map(left.map((part) => [part, part.distanceTo(place)]));
    left.sort((a, b) => (away.get(a) ?? 0) - (away.get(b) ?? 0));
    for (const { texture, sharp } of left.shift()?.pictures ?? []) {
      try {
        const image = await picture(sharp, signal);
        if (signal.aborted) return image.close();
        await replace(texture, image);
      } catch (error) {
        if (signal.aborted) return;
        console.error(`The picture ${sharp} stays soft`, error);
      }
    }
  }
}

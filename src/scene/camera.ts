/** What a camera sees: the fixed ones of art/land/layout.py, and the live one with its small lean toward the pointer. */
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from "three";
import layout from "../../public/scene/land/layout.json";

export type ViewName = keyof typeof layout.views;

/** Half the frame of the lenses in millimetres: across in the usual pictures, up in the upright ones of src/scene/orbit.ts. */
export const HALF_FRAME = 18;
const DESIGN_ASPECT = 16 / 9;
/** Narrower than this, the sides are cropped instead of the picture shrinking further. */
const NARROWEST = 1.2;
/** The wide view exists to show the whole island, so there only the empty sky beside it is cropped. */
const NARROWEST_WIDE = 0.6;
/** Windows up to the first aspect are upright, from the second on they are not, in between a mix. */
const UPRIGHT = { until: 0.8, gone: 1 };
/** From edge to edge of the window. */
const LEAN = { round: MathUtils.degToRad(6), up: MathUtils.degToRad(3) };

/** Where the camera is, what it looks at and how. */
export interface Shot {
  eye: Vector3;
  target: Vector3;
  /** Metres to what is sharp, and how far open the lens is there. */
  focus: number;
  fstop: number;
  /** Tangent of half the vertical field of view. */
  tall: number;
}

export function isViewName(name: string): name is ViewName {
  return Object.hasOwn(layout.views, name);
}

/** 1 in upright windows, 0 in the usual ones. */
export function uprightShare(aspect: number): number {
  return 1 - MathUtils.smoothstep(aspect, UPRIGHT.until, UPRIGHT.gone);
}

/** Wide windows see more at the sides, tall ones more above and below, down to `narrowest`. */
export function heldAspect(aspect: number, narrowest = NARROWEST_WIDE): number {
  return MathUtils.clamp(aspect, narrowest, DESIGN_ASPECT);
}

/** What the fixed camera of a view sees in a window of this shape. */
export function restingShot(view: ViewName, aspect: number): Shot {
  const { position, target, focus, fstop, lens } = layout.views[view];
  const held = heldAspect(aspect, view === "wide" ? NARROWEST_WIDE : NARROWEST);
  return {
    eye: new Vector3().fromArray(position),
    target: new Vector3().fromArray(target),
    focus,
    fstop,
    tall: HALF_FRAME / lens / held,
  };
}

export function createCamera() {
  const camera = new PerspectiveCamera(50, 1, 0.5, 400);
  const arm = new Spherical();
  return {
    camera,
    /** `x` and `y` are the pointer's place in the window, from -0.5 to 0.5. */
    aim({ eye, target, tall }: Shot, aspect: number, x: number, y: number) {
      const fov = MathUtils.radToDeg(2 * Math.atan(tall));
      if (camera.fov !== fov || camera.aspect !== aspect) {
        camera.fov = fov;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      arm.setFromVector3(camera.position.subVectors(eye, target));
      arm.theta -= x * LEAN.round;
      arm.phi += y * LEAN.up;
      camera.position.setFromSpherical(arm).add(target);
      camera.lookAt(target);
      camera.updateMatrixWorld();
    },
  };
}

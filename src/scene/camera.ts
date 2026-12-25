/** The cameras of art/land/layout.py, with a small lean toward the pointer. */
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from "three";
import layout from "../../public/scene/land/layout.json";

export type ViewName = keyof typeof layout.views;

/** Half the frame of the layout's lenses in millimetres: across in the usual pictures, up in the upright ones. */
const HALF_FRAME = 18;
const DESIGN_ASPECT = 16 / 9;
/** Narrower than this, the sides are cropped instead of the picture shrinking further. */
const NARROWEST = 1.2;
/** The wide view exists to show the whole island, so there only the empty sky beside it is cropped. */
const NARROWEST_WIDE = 0.6;
/** Windows up to the first aspect use the upright cameras, from the second on the usual ones, in between a mix. */
const UPRIGHT = { until: 0.8, gone: 1 };
/** From edge to edge of the window. What this can bring into sight is baked (art/kit/sight.py). */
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

/** 1 where the upright cameras hold, 0 where the usual ones do. */
export function uprightShare(aspect: number): number {
  return 1 - MathUtils.smoothstep(aspect, UPRIGHT.until, UPRIGHT.gone);
}

/** One of the two cameras of a view, for a window of this shape. */
export function shotOf(view: ViewName, upright: boolean, aspect: number): Shot {
  const usual = layout.views[view];
  const { position, target, focus, fstop, lens } = upright
    ? usual.portrait
    : usual;
  // Wide windows see more at the sides, tall ones more above and below.
  const held = MathUtils.clamp(
    aspect,
    view === "wide" ? NARROWEST_WIDE : NARROWEST,
    DESIGN_ASPECT,
  );
  return {
    eye: new Vector3().fromArray(position),
    target: new Vector3().fromArray(target),
    focus,
    fstop,
    tall: HALF_FRAME / lens / (upright ? 1 : held),
  };
}

/** A shot between two others. `eye` is given where the camera does not go in a straight line. */
export function mixed(
  a: Shot,
  b: Shot,
  share: number,
  eye = a.eye.clone().lerp(b.eye, share),
): Shot {
  const target = a.target.clone().lerp(b.target, share);
  // Sharp stays what the camera looks at, however far away the route takes it.
  const beyond = ({ eye, target, focus }: Shot) =>
    focus - eye.distanceTo(target);
  return {
    eye,
    target,
    focus: eye.distanceTo(target) + MathUtils.lerp(beyond(a), beyond(b), share),
    fstop: MathUtils.lerp(a.fstop, b.fstop, share),
    tall: MathUtils.lerp(a.tall, b.tall, share),
  };
}

export function restingShot(view: ViewName, aspect: number): Shot {
  return mixed(
    shotOf(view, false, aspect),
    shotOf(view, true, aspect),
    uprightShare(aspect),
  );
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

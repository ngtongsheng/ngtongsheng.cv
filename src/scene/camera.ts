/** The cameras of art/land/layout.py, with a small lean toward the pointer. */
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from "three";
import layout from "../../public/scene/land/layout.json";

/** The approved still of the corner, and what an unknown name shows. */
const CAFE = "cafe";
/** A 41.5 mm lens on a 36 mm wide frame. */
const HALF_WIDTH = 18 / 41.5;
const DESIGN_ASPECT = 16 / 9;
/** Narrower than this, the sides are cropped instead of the picture shrinking further. */
const NARROWEST = 1.2;
/** The wide view exists to show the whole island, so there only the empty sky beside it is cropped. */
const NARROWEST_WIDE = 0.6;
/** On a portrait screen the cafe's view slides from the whole corner toward the cafe and its sign. */
const PORTRAIT = { aspect: 0.5, pan: -1.6 };
/** From edge to edge of the window. What this can bring into sight is baked (art/kit/sight.py). */
const LEAN = { round: MathUtils.degToRad(6), up: MathUtils.degToRad(3) };

const views = new Map(Object.entries(layout.views));

export interface View {
  eye: Vector3;
  target: Vector3;
  /** Metres to what is sharp, and how far open the lens is there. */
  focus: number;
  fstop: number;
  /** How far the target slides sideways on a portrait screen. */
  pan: number;
  /** The aspect ratio below which the sides are cropped. */
  narrowest: number;
}

export function viewNamed(name: string | null): View {
  const known = name !== null && views.has(name) ? name : CAFE;
  const { position, target, focus, fstop } =
    views.get(known) ?? layout.views[CAFE];
  return {
    eye: new Vector3().fromArray(position),
    target: new Vector3().fromArray(target),
    focus,
    fstop,
    pan: known === CAFE ? PORTRAIT.pan : 0,
    narrowest: known === "wide" ? NARROWEST_WIDE : NARROWEST,
  };
}

/** Vertical field of view in degrees: wide windows see more at the sides, tall ones more above and below. */
function fieldOfView(aspect: number, narrowest: number): number {
  const held = Math.min(Math.max(aspect, narrowest), DESIGN_ASPECT);
  return MathUtils.radToDeg(2 * Math.atan(HALF_WIDTH / held));
}

export function createCamera(view: View) {
  const camera = new PerspectiveCamera(
    fieldOfView(DESIGN_ASPECT, view.narrowest),
    1,
    0.5,
    400,
  );
  const rest = new Spherical().setFromVector3(
    view.eye.clone().sub(view.target),
  );
  const eye = new Spherical();
  const target = view.target.clone();
  return {
    camera,
    /** What the camera looks at. */
    target,
    resize(aspect: number) {
      camera.aspect = aspect;
      camera.fov = fieldOfView(aspect, view.narrowest);
      camera.updateProjectionMatrix();
      const narrow = MathUtils.clamp(
        (NARROWEST - aspect) / (NARROWEST - PORTRAIT.aspect),
        0,
        1,
      );
      target.setX(view.target.x + view.pan * narrow);
    },
    /** `x` and `y` are the pointer's place in the window, from -0.5 to 0.5. */
    aim(x: number, y: number) {
      eye.copy(rest);
      eye.theta -= x * LEAN.round;
      eye.phi += y * LEAN.up;
      camera.position.setFromSpherical(eye).add(target);
      camera.lookAt(target);
      camera.updateMatrixWorld();
    },
  };
}

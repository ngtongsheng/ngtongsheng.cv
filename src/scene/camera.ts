/** The still camera of art/scenes/cafe-corner.py, with a small lean toward the pointer. */
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from "three";

const EYE = new Vector3(2.2, 5.3, 18.2);
const TARGET = new Vector3(0.15, 1.88, 0);
/** A 41.5 mm lens on a 36 mm wide frame. */
const HALF_WIDTH = 18 / 41.5;
const DESIGN_ASPECT = 16 / 9;
/** Narrower than this, the sides are cropped instead of the picture shrinking further. */
const NARROWEST = 1.2;
/** On a portrait screen the view slides from the whole corner toward the cafe and its sign. */
const PORTRAIT = { aspect: 0.5, pan: -1.6 };
/** Well inside the arc the baked faces cover (art/README.md). */
const LEAN = { round: MathUtils.degToRad(6), up: MathUtils.degToRad(3) };

/** Vertical field of view in degrees: wide windows see more at the sides, tall ones more above and below. */
export function fieldOfView(aspect: number): number {
  const held = Math.min(Math.max(aspect, NARROWEST), DESIGN_ASPECT);
  return MathUtils.radToDeg(2 * Math.atan(HALF_WIDTH / held));
}

export function createCamera() {
  const camera = new PerspectiveCamera(fieldOfView(DESIGN_ASPECT), 1, 0.5, 400);
  const rest = new Spherical().setFromVector3(EYE.clone().sub(TARGET));
  const eye = new Spherical();
  const target = TARGET.clone();
  return {
    camera,
    /** What the camera looks at. */
    target,
    resize(aspect: number) {
      camera.aspect = aspect;
      camera.fov = fieldOfView(aspect);
      camera.updateProjectionMatrix();
      const narrow = MathUtils.clamp(
        (NARROWEST - aspect) / (NARROWEST - PORTRAIT.aspect),
        0,
        1,
      );
      target.setX(TARGET.x + PORTRAIT.pan * narrow);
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

/**
 * An open screen keyboard shrinks the page. The picture keeps its height meanwhile and the keyboard covers its lower part,
 * so that the camera does not jump and nothing is allocated anew.
 */
export function createKeyboardGuard(coarsePointer: boolean) {
  let kept = { width: 0, height: 0 };
  let covered = false;
  return {
    /** How high to draw on a page of this size. `typing` is true while a text box has the focus. */
    heightFor(width: number, height: number, typing: boolean): number {
      // Sending drops the focus before the keyboard has gone, so once covered only the size counts.
      covered =
        coarsePointer &&
        (typing || covered) &&
        width === kept.width &&
        height < kept.height;
      if (!covered) kept = { width, height };
      return kept.height;
    },
  };
}

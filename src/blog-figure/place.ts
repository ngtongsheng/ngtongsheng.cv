export type Pose = { x: number; y: number; turn?: number; scale?: number; opacity?: number };

/** Puts a group, drawn around its own 0,0, somewhere in the figure. Without size or opacity it is not there at all. */
export function place(group: SVGGElement, { x, y, turn = 0, scale = 1, opacity = 1 }: Pose): void {
  const visible = opacity > 0 && scale > 0;
  group.style.display = visible ? "" : "none";
  if (!visible) return;
  group.style.opacity = String(opacity);
  group.setAttribute("transform", `translate(${x} ${y}) rotate(${turn}) scale(${scale})`);
}

export function hide(group: SVGGElement): void {
  group.style.display = "none";
}

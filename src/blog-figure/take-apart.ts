import { svgElement } from "./svg.ts";

export type FigureBox = {
  /** Holds all of the box; its middle is `centre`. */
  group: SVGGElement;
  fill: SVGElement;
  outline: SVGElement;
  /** Texts and badges, in the order of the figure. */
  contents: SVGElement[];
  centre: { x: number; y: number };
  dashed: boolean;
  /** A wide area that other boxes stand on. */
  layer: boolean;
};
export type FigureArrow = { line: SVGElement; marker: string; labels: SVGElement[]; dashed: boolean };
export type FigureParts = {
  /** Everything the camera looks at, from back to front. `between` and `front` are empty, for parts that move. */
  world: Record<"paper" | "layers" | "arrows" | "between" | "boxes" | "labels" | "front", SVGGElement>;
  box(name: string): FigureBox;
  /** By the order in the figure, from 0. */
  arrow(index: number): FigureArrow;
};

/**
 * Sorts a figure's own elements into boxes and arrows that can move on their own. It relies on the order in which the
 * figures are written: a box or an arrow, then the texts and badges that belong to it. The first text names a box.
 */
export function takeApart(svg: SVGSVGElement): FigureParts {
  const pieces = [...svg.children].filter((child) => child instanceof SVGElement && child.tagName !== "defs");
  const layer = () => svgElement("g", {}, svg);
  const world = {
    paper: layer(),
    layers: layer(),
    arrows: layer(),
    between: layer(),
    boxes: layer(),
    labels: layer(),
    front: layer(),
  };
  const boxes = new Map<string, FigureBox>();
  const arrows: FigureArrow[] = [];
  let owner: FigureBox | FigureArrow | undefined;

  for (const piece of pieces) {
    if (!(piece instanceof SVGElement)) continue;
    if (piece instanceof SVGRectElement) {
      owner = takeBox(piece, piece.classList.contains("d-layer") ? world.layers : world.boxes);
    } else if (piece.matches("path.a")) {
      owner = takeArrow(piece, world.arrows);
      arrows.push(owner);
    } else if (!owner) {
      throw new Error(`A <${piece.tagName}> stands before the first box of the figure`);
    } else if ("group" in owner) {
      const name = piece.textContent;
      if (owner.contents.length === 0 && name) boxes.set(name, owner);
      owner.contents.push(piece);
      owner.group.append(piece);
    } else {
      owner.labels.push(piece);
      world.labels.append(piece);
    }
  }

  return {
    world,
    box: (name) => found(boxes.get(name), `box "${name}"`),
    arrow: (index) => found(arrows[index], `arrow ${index}`),
  };
}

function takeBox(rect: SVGRectElement, parent: SVGGElement): FigureBox {
  const group = svgElement("g", {}, parent);
  const fill = svgElement("rect", {}, group);
  for (const { name, value } of rect.attributes) fill.setAttribute(name, value);
  fill.style.stroke = "none";
  rect.style.fill = "none";
  rect.setAttribute("pathLength", "1");
  group.append(rect);
  const { x, y, width, height } = rect;
  const centre = { x: x.baseVal.value + width.baseVal.value / 2, y: y.baseVal.value + height.baseVal.value / 2 };
  const [dashed, layer] = [rect.classList.contains("ext"), rect.classList.contains("d-layer")];
  return { group, fill, outline: rect, contents: [], centre, dashed, layer };
}

function takeArrow(line: SVGElement, parent: SVGGElement): FigureArrow {
  line.setAttribute("pathLength", "1");
  parent.append(line);
  const marker = line.getAttribute("marker-end") ?? "";
  return { line, marker, labels: [], dashed: line.classList.contains("async") };
}

function found<Part>(part: Part | undefined, name: string): Part {
  if (part === undefined) throw new Error(`The figure has no ${name}`);
  return part;
}

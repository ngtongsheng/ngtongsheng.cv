import { timing as oneProxy } from "./figures/one-proxy.timing.ts";
import type { Timing } from "./script.ts";
import type { Draw } from "./stage.ts";

export type FigureSource = {
  voice: string;
  timing: Timing;
  /** Stands in the caption line while nothing plays. */
  invitation: string;
  /** The drawing code, fetched when the figure is first played. */
  load(): Promise<{ draw: Draw }>;
};

/** By the name in `data-figure`. */
export const figures: Readonly<Record<string, FigureSource>> = {
  "one-proxy": {
    voice: "/blog/figure/one-proxy.mp3",
    timing: oneProxy,
    invitation: "Follow one call",
    load: () => import("./figures/one-proxy.ts"),
  },
};

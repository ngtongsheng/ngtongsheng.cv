"use client";

import { usePathname } from "next/navigation";
import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Most posts have no playing figure, so the controls are a file of their own.
const PlayingFigure = lazy(() => import("./playing-figure.tsx"));

type Place = { name: string; frame: HTMLElement; controls: HTMLElement };

/** Adds a player to every `figure[data-figure]` of the post. The article is plain HTML that React does not know. */
export function PlayingFigures() {
  // A new page is a new article, while the layout around it stays.
  return <FiguresOfPage key={usePathname()} />;
}

function FiguresOfPage() {
  const [places, setPlaces] = useState<Place[]>([]);

  useEffect(() => {
    const found: Place[] = [];
    for (const element of document.querySelectorAll<HTMLElement>("figure[data-figure]")) {
      const name = element.dataset.figure;
      const frame = element.querySelector<HTMLElement>(".fig-scroll");
      if (!name || !frame) continue;
      const controls = document.createElement("div");
      controls.className = "figure-controls";
      frame.after(controls);
      found.push({ name, frame, controls });
    }
    setPlaces(found);
    return () => {
      for (const { controls } of found) controls.remove();
    };
  }, []);

  return places.map(({ name, frame, controls }) =>
    createPortal(
      <Suspense>
        <PlayingFigure name={name} frame={frame} />
      </Suspense>,
      controls,
      name,
    ),
  );
}

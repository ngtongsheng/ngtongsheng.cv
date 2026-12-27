"use client";

import { Button, Slider } from "@ngtongsheng/design-system";
import { useEffect, useRef, useState } from "react";
import { figures } from "./figures.ts";
import { atRest, createPlayer, type Player } from "./player.ts";
import { captionAt } from "./script.ts";

/** One press of an arrow key. */
const KEY_SECONDS = 5;
const failures = {
  sound: "The sound did not load. Try again.",
  picture: "The moving picture did not load. Try again.",
};

/** The controls of the figure called `name`. `frame` is the box that holds its SVG. */
export default function PlayingFigure({ name, frame }: { name: string; frame: HTMLElement }) {
  const figure = figures[name];
  if (!figure) throw new Error(`No playing figure is called "${name}"`);
  const [state, setState] = useState(atRest);
  const player = useRef<Player | null>(null);

  useEffect(() => {
    const created = createPlayer(frame, figure, setState);
    player.current = created;
    return () => created.close();
  }, [frame, figure]);

  const { length, lines } = figure.timing;
  const time = state.time ?? 0;
  const seek = (to: number) => player.current?.seek(Math.min(Math.max(to, 0), length));

  return (
    <>
      <Button
        label={state.playing ? "Pause" : "Play"}
        icon={state.playing ? "pause" : "play"}
        iconOnly
        round
        onClick={() => player.current?.toggle()}
      />
      <p className="figure-caption">
        {state.failed && <span role="alert">{failures[state.failed]}</span>}
        {!state.failed && (state.time === null ? figure.invitation : captionAt(lines, time))}
      </p>
      <Slider
        label="Position"
        size="small"
        max={length}
        step="any"
        value={time}
        text={`${Math.round(time)} of ${Math.round(length)} seconds`}
        onChange={seek}
        onStep={(direction) => seek(time + direction * KEY_SECONDS)}
      />
    </>
  );
}

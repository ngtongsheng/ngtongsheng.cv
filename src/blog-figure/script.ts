/** What the voice says and when, as `pnpm figure:voice` writes it. */
export type Timing = {
  readonly length: number;
  readonly words: readonly { readonly text: string; readonly start: number; readonly end: number }[];
  readonly lines: readonly Line[];
};
type Line = { readonly text: string; readonly start: number };

const plain = (text: string) => text.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/**
 * Gives the second at which a word or phrase starts, by default the first time it is said. It throws when the script
 * does not say it, so a changed script cannot leave a moment behind.
 */
export function spokenIn(timing: Timing): (phrase: string, occurrence?: number) => number {
  const said = timing.words.map((word) => plain(word.text));
  return (phrase, occurrence = 1) => {
    const wanted = phrase.split(" ").map(plain);
    const starts = timing.words.filter((_, index) => wanted.every((word, offset) => said[index + offset] === word));
    const found = starts[occurrence - 1];
    if (!found) throw new Error(`The script says "${phrase}" ${starts.length} times, not ${occurrence}`);
    return found.start;
  };
}

export function captionAt(lines: readonly Line[], time: number): string {
  return (lines.findLast((line) => line.start <= time) ?? lines[0])?.text ?? "";
}

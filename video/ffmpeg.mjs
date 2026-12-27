// The ffmpeg of the figure scripts.
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Runs ffmpeg and gives what it reports. */
export async function ffmpeg(...args) {
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-nostats", "-y", ...args], { maxBuffer: 2 ** 26 });
  return stderr;
}

/** An ffmpeg that is fed through its input. `finish` waits for the file. */
export function ffmpegPipe(...args) {
  const child = spawn("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["pipe", "ignore", "inherit"] });
  const closed = once(child, "close");
  // A dead ffmpeg is reported by its exit code.
  child.stdin.on("error", () => {});
  return {
    async write(chunk) {
      if (child.exitCode !== null) throw new Error("ffmpeg stopped early");
      if (!child.stdin.write(chunk)) await Promise.race([once(child.stdin, "drain"), closed]);
    },
    async finish() {
      child.stdin.end();
      const [code] = await closed;
      if (code !== 0) throw new Error(`ffmpeg failed with code ${code}`);
    },
  };
}

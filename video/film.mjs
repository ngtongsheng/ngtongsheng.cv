// The film of a playing figure: several Chromes each draw a stretch of it, then ffmpeg puts them together
// with the mixed sound.
import { rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ffmpeg, ffmpegPipe } from "./ffmpeg.mjs";

const FRAMES_PER_SECOND = 30;
const BROWSERS = 6;
/** A little under 6 MB, for what the container adds. */
const TARGET_BYTES = 5_800_000;
const AUDIO_BITS = 96_000;
/** Chrome's JPEG pictures, as the colours that H.264 video is read with. */
const COLOURS = "scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p";
const BT709 = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];

/**
 * `openPage` starts a Chrome with the figure in it, calls its argument with a function that gives the picture at a
 * second, and closes that Chrome however this ends.
 */
export async function filmFigure({ openPage, length, sound, folder, out }) {
  const frames = Math.round(length * FRAMES_PER_SECOND);
  let failed = false;

  async function filmPart(index) {
    const file = join(folder, `part-${index}.mp4`);
    const first = Math.floor((frames * index) / BROWSERS);
    const end = Math.floor((frames * (index + 1)) / BROWSERS);
    try {
      await openPage(async (picture) => {
        const encoder = ffmpegPipe(
          "-f",
          "image2pipe",
          "-framerate",
          String(FRAMES_PER_SECOND),
          "-i",
          "-",
          "-vf",
          COLOURS,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "12",
          ...BT709,
          file,
        );
        try {
          for (let frame = first; frame < end && !failed; frame++) {
            await encoder.write(Buffer.from(await picture(frame / FRAMES_PER_SECOND), "base64"));
          }
        } finally {
          await encoder.finish();
        }
      });
    } catch (error) {
      // The other Chromes stop at their next picture and close.
      failed = true;
      throw error;
    }
    return file;
  }

  const parts = await Promise.allSettled(Array.from({ length: BROWSERS }, (_, index) => filmPart(index)));
  const broken = parts.find((part) => part.status === "rejected");
  if (broken) throw broken.reason;

  const list = join(folder, "parts.txt");
  await writeFile(list, parts.map((part) => `file '${part.value.replaceAll("\\", "/")}'`).join("\n"));
  const videoBits = Math.floor((TARGET_BYTES * 8) / length - AUDIO_BITS);
  const passLog = join(folder, "pass");
  const video = [
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    list,
    "-i",
    sound,
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-tune",
    "animation",
    "-b:v",
    String(videoBits),
    "-pix_fmt",
    "yuv420p",
    ...BT709,
    "-passlogfile",
    passLog,
  ];
  await ffmpeg(...video, "-pass", "1", "-an", "-f", "null", "-");
  await ffmpeg(...video, "-pass", "2", "-c:a", "aac", "-b:a", String(AUDIO_BITS), "-movflags", "+faststart", out);
  const leftovers = [list, `${passLog}-0.log`, `${passLog}-0.log.mbtree`, ...parts.map((part) => part.value)];
  await Promise.all(leftovers.map((file) => rm(file)));
  console.log(`${out}: ${((await stat(out)).size / 1e6).toFixed(2)} MB, ${frames} pictures`);
}

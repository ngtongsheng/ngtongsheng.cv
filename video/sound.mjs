// Usage: pnpm figure:sound <name>
// The sound of a playing figure: the voice from `pnpm figure:voice` with the effects of its beats under it,
// as public/blog/figure/<name>.mp3 and, for the film, video/out/<name>/mix.wav.
import { existsSync } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { effectsWav, RATE } from "./effects.mjs";
import { ffmpeg } from "./ffmpeg.mjs";

const ROOT = join(import.meta.dirname, "..");
const VOICE_LUFS = -16;
/** Integrated loudness of the effects, and the loudest moment they may have. Both keep every word clear. */
const EFFECTS_LUFS = VOICE_LUFS - 14;
const EFFECTS_MOMENT_LUFS = VOICE_LUFS - 10;
/** Under the -1 dB that the MP3 may reach, because encoding adds peaks. */
const LIMIT = `alimiter=limit=${(10 ** (-2 / 20)).toFixed(4)}:level=disabled:latency=1`;

async function measure(path) {
  const report = await ffmpeg("-i", path, "-af", "ebur128=peak=true", "-f", "null", "-");
  const summary = report.slice(report.lastIndexOf("Summary:"));
  const number = (pattern) => Number(summary.match(pattern)?.[1]);
  return {
    loudness: number(/I:\s+(-?[\d.]+) LUFS/),
    peak: number(/Peak:\s+(-?[\d.]+) dBFS/),
    moment: Math.max(...[...report.matchAll(/\bM:\s*(-?[\d.]+)/g)].map((match) => Number(match[1]))),
  };
}

const name = process.argv[2];
const out = join(ROOT, "video/out", name ?? "");
const voice = join(out, "voice.wav");
if (!name || !existsSync(voice)) {
  console.error(`Usage: pnpm figure:sound <name>, after pnpm figure:voice <name>`);
  process.exit(2);
}
const source = (kind) => pathToFileURL(join(ROOT, "src/blog-figure/figures", `${name}.${kind}.ts`)).href;
const [{ sounds }, { timing }] = await Promise.all([import(source("beats")), import(source("timing"))]);

await mkdir(out, { recursive: true });
const effects = join(out, "effects.wav");
const levelledVoice = join(out, "voice-levelled.wav");
const levelledEffects = join(out, "effects-levelled.wav");
const mix = join(out, "mix.wav");
const mp3 = join(ROOT, "public/blog/figure", `${name}.mp3`);
await writeFile(effects, effectsWav(sounds, timing.length));

const level = (input, gain, output) =>
  ffmpeg("-i", input, "-af", `aresample=${RATE},volume=${gain.toFixed(2)}dB,${LIMIT}`, output);

let voiceGain = VOICE_LUFS - (await measure(voice)).loudness;
await level(voice, voiceGain, levelledVoice);
// The limiter takes a little loudness away; give it back once.
voiceGain += VOICE_LUFS - (await measure(levelledVoice)).loudness;
await level(voice, voiceGain, levelledVoice);

const raw = await measure(effects);
await level(effects, Math.min(EFFECTS_LUFS - raw.loudness, EFFECTS_MOMENT_LUFS - raw.moment), levelledEffects);

await ffmpeg(
  "-i",
  levelledVoice,
  "-i",
  levelledEffects,
  "-filter_complex",
  `amix=inputs=2:normalize=0:duration=first,${LIMIT}`,
  mix,
);
const encode = (gain) =>
  ffmpeg("-i", mix, "-af", `volume=${gain.toFixed(2)}dB,${LIMIT}`, "-ac", "1", "-b:a", "96k", mp3);
await encode(0);
// The MP3 comes out a little quieter than what went in.
await encode(VOICE_LUFS - (await measure(mp3)).loudness);

for (const path of [levelledVoice, levelledEffects, mp3]) {
  const { loudness, peak, moment } = await measure(path);
  console.log(`${relative(ROOT, path)}: ${loudness} LUFS, loudest moment ${moment} LUFS, peak ${peak} dB`);
}
console.log(`${sounds.length} sounds, MP3 ${((await stat(mp3)).size / 1000).toFixed(0)} kB`);

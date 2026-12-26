// The sound effects of a playing figure. All are calculated, so there is no sample to license.
export const RATE = 48_000;

/** Noise from a fixed seed, so every run makes the same file. */
function noiseSource() {
  let seed = 7;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 1073741823.5 - 1;
  };
}

/** Each kind gives its length and its samples, by the seconds since it started. */
const KINDS = {
  pop: () => [0.12, (x) => 0.12 * Math.sin(2 * Math.PI * (420 * x + 500 * x * x)) * Math.exp(-x * 42)],
  thud: (noise) => {
    let low = 0;
    return [
      0.3,
      (x) => {
        low += 0.25 * (noise() - low);
        const knock = Math.sin(2 * Math.PI * (75 * x + 3 * (1 - Math.exp(-x * 30)))) * Math.exp(-x * 17);
        return 0.42 * (knock + low * 0.9 * Math.exp(-x * 55));
      },
    ];
  },
  swish: (noise, seconds) => {
    let low = 0;
    let lower = 0;
    return [
      seconds,
      (x) => {
        const swell = Math.sin((Math.PI * x) / seconds) ** 2;
        low += (0.05 + 0.16 * swell) * (noise() - low);
        lower += 0.02 * (low - lower);
        return 0.32 * swell * (low - lower) * 1.6;
      },
    ];
  },
  pen: (noise, seconds) => {
    let low = 0;
    return [
      seconds,
      (x) => {
        low += 0.5 * (noise() - low);
        const stroke = 0.4 + 0.6 * Math.abs(Math.sin(x * 38));
        return 0.06 * (noise() - low) * stroke * Math.min(1, x * 20, (seconds - x) * 12);
      },
    ];
  },
  hum: (_, seconds) => [
    seconds,
    (x) => {
      const tremble = 1 + 0.5 * Math.sin(2 * Math.PI * 15 * x);
      return 0.05 * Math.sin((Math.PI * x) / seconds) * Math.sin(2 * Math.PI * 92 * x) * tremble;
    },
  ],
};

/** A mono 16 bit WAV file of `length` seconds with every sound at its moment. */
export function effectsWav(sounds, length) {
  const track = new Float32Array(Math.round(length * RATE));
  const noise = noiseSource();
  for (const { kind, at, seconds } of sounds) {
    const [duration, sample] = KINDS[kind](noise, seconds);
    const first = Math.round(at * RATE);
    for (let i = 0; i < duration * RATE && first + i < track.length; i++) track[first + i] += sample(i / RATE);
  }
  return wav(track);
}

function wav(track) {
  const out = Buffer.alloc(44 + track.length * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + track.length * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(track.length * 2, 40);
  track.forEach((value, i) => {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + i * 2);
  });
  return out;
}

#!/usr/bin/env node
/**
 * Builds the recorded sound, `public/sound/*.mp3`, and what the page needs to know about it,
 * `src/audio/recordings.json`, from the Freesound originals. The originals are not in the repository:
 * download each from its page in SOURCES (a free Freesound account will do) into one folder, keeping
 * Freesound's file names (they start with the sound's number), then:
 *
 *   node scripts/sounds.mjs --from <that folder> [--ffmpeg <path to ffmpeg>]
 *
 * Everything comes out mono at 44.1 kHz but the wind, which keeps both channels. Each loop is cut where it
 * joins itself best and cross-faded, then written with MARGIN seconds of itself before and after, so it
 * still loops cleanly in a browser that decodes an MP3 a few milliseconds early or late. A slice of a
 * revving engine has its pitch held still first: the engine's speed through the slice is measured from the
 * spacing of its harmonics (once per cycle of 720°, so rpm / 120 apart), and the slice is played faster
 * where the engine was slower and slower where it was faster. Its loudness is then held level, so a loop cut
 * from a blip does not swell and fall with it, and its end meets its start at the same loudness.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './chrome.mjs';

const { values: opts } = parseArgs({ options: { from: { type: 'string' }, ffmpeg: { type: 'string', default: 'ffmpeg' }, verbose: { type: 'boolean', default: false } } });
if (!opts.from) throw new Error('--from names the folder with the Freesound originals');

const RATE = 44100;
/** Seconds of each loop written before and after it. */
const MARGIN = 0.05;
const OUT = join(ROOT, 'public/sound');

/** The originals. All on freesound.org; each licence was read on its page on 31 December 2026. */
const SOURCES = {
  369797: { title: 'subaru impreza start up-idle-launch limiter.wav', author: 't33kno', licence: 'CC0 1.0', url: 'https://freesound.org/people/t33kno/sounds/369797/' },
  625702: { title: 'Subaru Impreza STI idling', author: 'MilanKovanda', licence: 'CC BY 4.0', url: 'https://freesound.org/people/MilanKovanda/sounds/625702/' },
  273334: { title: 'WRX - Exhaust sounds', author: 'ulose2piranha', licence: 'CC0 1.0', url: 'https://freesound.org/people/ulose2piranha/sounds/273334/' },
  685233: { title: 'Car driving at fast speed on dirt road, recorded with microphone through the window', author: 'felix.blume', licence: 'CC0 1.0', url: 'https://freesound.org/people/felix.blume/sounds/685233/' },
  612011: { title: 'inside car 90 km asphalt 190710_0056.wav', author: 'klankbeeld', licence: 'CC BY 4.0', url: 'https://freesound.org/people/klankbeeld/sounds/612011/' },
  487826: { title: 'Car_Drive_Splash_02.wav', author: 'BenDrain', licence: 'CC0 1.0', url: 'https://freesound.org/people/BenDrain/sounds/487826/' },
  637161: { title: 'auto car or van stop brake skid gravel short.flac', author: 'kyles', licence: 'CC0 1.0', url: 'https://freesound.org/people/kyles/sounds/637161/' },
  361487: { title: 'Wind Whipping By.wav', author: 'FunWithSound', licence: 'CC0 1.0', url: 'https://freesound.org/people/FunWithSound/sounds/361487/' },
};

/** Takes off the rumble below the engine and the hiss above what a pitch shift can carry. */
const ENGINE_FILTER = 'highpass=f=28,lowpass=f=11000';

/**
 * The engine, as loops at the speeds the recordings hold, quietest first. `at` lists the slices of the
 * original it is made of, in seconds, joined end to end; `rpm` is the range its speed is looked for in.
 * `steady` holds the pitch still and evens out the loudness before looping. The idle is the real STI. The
 * rest are free revs of a 2003 WRX: a hold near 3500, the tops and the tails of blips, so the 2500 and 4300
 * are the engine just off the throttle, and the tops of its three highest revs, near 6300. The 2003
 * Impreza's fast idle, a second after it starts, fills the gap above idle.
 */
const ENGINE = [
  { name: 'engine-idle', from: 625702, at: [[0.2, 3.95]], rpm: [750, 1050], steady: false },
  { name: 'engine-1400', from: 369797, at: [[1.1, 1.95]], rpm: [1250, 1650], steady: true },
  { name: 'engine-2500', from: 273334, at: [[10.2, 10.85], [26.25, 26.8]], rpm: [2000, 2950], steady: true },
  { name: 'engine-3500', from: 273334, at: [[22.9, 24.85]], rpm: [3200, 3950], steady: true },
  { name: 'engine-4300', from: 273334, at: [[16.25, 16.8], [24.95, 25.36]], rpm: [3900, 4700], steady: true },
  { name: 'engine-6300', from: 273334, at: [[7.56, 7.88], [11.22, 11.47], [19.0, 19.72]], rpm: [5700, 7000], steady: true },
];
/** How loud each engine loop is made, in dB RMS: all alike, so the page sets how loud the engine is at each speed. */
const ENGINE_LEVEL = -17;

/**
 * The start: the crank, the catch and the settle of the 2003 Impreza, then a little of its idle. `settled` is
 * where the loops take over, in seconds from the start of the slice. `ride` turns parts of it up or down,
 * in dB at moments in the original, straight lines between: the starter, some 25 dB under the catch where
 * the microphone was, comes up to be heard, and the flare as it catches comes down a little.
 */
const START = {
  name: 'start',
  from: 369797,
  at: [0.06, 4.45],
  settled: 3.2,
  ride: [
    [0.06, 14],
    [0.33, 14],
    [0.43, 0],
    [0.5, -3],
    [1.2, -3],
    [1.6, 0],
  ],
};

/** The tyres, the water and the wind: long steady stretches, looped. `level` is the loudness each is set to, in dB RMS. */
const BEDS = [
  // The stones: the wind and the motor under them taken off, the crunch kept.
  { name: 'gravel', from: 685233, at: [40, 52], filter: 'highpass=f=260,highpass=f=260,lowpass=f=12000', level: -20 },
  // The roar of tyres on a smooth road, from inside a quiet car.
  { name: 'tarmac', from: 612011, at: [30, 40], filter: 'highpass=f=45,lowpass=f=9000', level: -20 },
  // The wash of water round the wheels, after the splash going in.
  { name: 'water', from: 487826, at: [2.4, 7.4], filter: 'highpass=f=80', level: -20 },
  // A tyre scrabbling sideways over gravel, from the middle of a skid.
  { name: 'skid', from: 637161, at: [0.22, 0.9], filter: 'highpass=f=120', level: -20, fade: 0.12 },
  { name: 'wind', from: 361487, at: [2, 12], filter: 'highpass=f=70', level: -20, stereo: true },
];

/** The splash going into water: played once, faded out at its end. */
const SPLASH = { name: 'splash', from: 487826, at: [0.15, 2.4], filter: 'highpass=f=80', level: -17 };

const files = readdirSync(opts.from);
const fileOf = (id) => {
  const name = files.find((f) => f.startsWith(`${id}__`));
  if (!name) throw new Error(`No file for Freesound ${id} in ${opts.from}: download ${SOURCES[id].url}`);
  return join(opts.from, name);
};

/** Part of an original as samples, through ffmpeg's filters. Interleaved if two channels. */
function decode(id, [from, to], { rate = RATE, channels = 1, filter } = {}) {
  const args = ['-v', 'error', '-ss', String(from), '-to', String(to), '-i', fileOf(id), ...(filter ? ['-af', filter] : []), '-ac', String(channels), '-ar', String(rate), '-f', 'f32le', '-'];
  const run = spawnSync(opts.ffmpeg, args, { maxBuffer: 1 << 30 });
  if (run.status !== 0) throw new Error(`ffmpeg could not read ${id}: ${run.stderr}`);
  const bytes = run.stdout;
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4).slice();
}

function encode(name, samples, channels = 1) {
  const file = join(OUT, `${name}.mp3`);
  const args = ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', String(channels), '-i', '-', '-c:a', 'libmp3lame', '-q:a', '2', file];
  const run = spawnSync(opts.ffmpeg, args, { input: Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength) });
  if (run.status !== 0) throw new Error(`ffmpeg could not write ${name}: ${run.stderr}`);
  return statSync(file).size;
}

// --- Measuring the engine's speed

/** In-place radix-2 FFT of `re` and `im`, whose length is a power of two. */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const [c, s] = [Math.cos(step * k), Math.sin(step * k)];
        const a = start + k;
        const b = a + size / 2;
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

const TRACK_RATE = 4000;
const TRACK_FFT = 1 << 15;

/**
 * The engine's speed through a slice, every 50 ms: for each window of six cycles at the slowest speed looked
 * for (0.25 to 1.2 s), the spacing between harmonics, searched between `lo` and `hi` rpm, whose sixteen
 * multiples stand highest above the points halfway between them, on a log spectrum.
 */
function track(id, at, [lo, hi]) {
  const x = decode(id, at, { rate: TRACK_RATE });
  const win = Math.min(x.length - 1, Math.round(Math.min(1.2, Math.max(0.25, (6 * 120) / lo)) * TRACK_RATE));
  const hop = Math.round(0.05 * TRACK_RATE);
  const binHz = TRACK_RATE / TRACK_FFT;
  const points = [];
  for (let i = 0; i + win <= x.length; i += hop) {
    const re = new Float64Array(TRACK_FFT);
    const im = new Float64Array(TRACK_FFT);
    for (let k = 0; k < win; k++) re[k] = x[i + k] * (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (win - 1)));
    fft(re, im);
    const mag = new Float64Array(TRACK_FFT / 2);
    let top = 0;
    for (let k = 0; k < mag.length; k++) top = Math.max(top, (mag[k] = Math.hypot(re[k], im[k])));
    const log = mag.map((m) => Math.log1p((m / (top || 1)) * 3000));
    const at_ = (hz) => {
      const p = hz / binHz;
      const k = Math.floor(p);
      return k + 1 < log.length ? log[k] + (log[k + 1] - log[k]) * (p - k) : 0;
    };
    let best = 0;
    let score = -Infinity;
    for (let d = lo / 120; d <= hi / 120; d += 0.01) {
      let on = 0;
      let off = 0;
      for (let h = 1; h <= 16; h++) {
        on += at_(h * d);
        off += at_((h + 0.5) * d);
      }
      if (on - off > score) [best, score] = [d, on - off];
    }
    points.push({ t: (i + win / 2) / TRACK_RATE, rpm: best * 120 });
  }
  return points;
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/**
 * The engine's speed at any moment of a slice, from its readings: a reading more than 4% off the median of
 * the five around it is dropped, the rest are averaged in threes and joined by straight lines, and the
 * first and last hold before and after them.
 */
function speedOf(points) {
  const kept = points.filter((q, i) => Math.abs(q.rpm / median(points.slice(Math.max(0, i - 2), i + 3).map((p) => p.rpm)) - 1) < 0.04);
  const smooth = kept.map((q, i) => {
    const near = kept.slice(Math.max(0, i - 1), i + 2);
    return { t: q.t, rpm: near.reduce((sum, p) => sum + p.rpm, 0) / near.length };
  });
  const speed = (t) => {
    if (t <= smooth[0].t) return smooth[0].rpm;
    const k = smooth.findIndex((q) => q.t >= t);
    if (k < 0) return smooth[smooth.length - 1].rpm;
    const [a, b] = [smooth[k - 1], smooth[k]];
    return a.rpm + ((b.rpm - a.rpm) * (t - a.t)) / (b.t - a.t);
  };
  return { speed, kept: kept.length, of: points.length };
}

// --- Shaping the samples

/** Plays `x` back so the engine's speed, `speed(t)` at each moment, comes out as `target` throughout. */
function holdPitch(x, speed, target) {
  // Output seconds per input second, summed sample by sample.
  const when = new Float64Array(x.length);
  for (let i = 1; i < x.length; i++) when[i] = when[i - 1] + speed(i / RATE) / target / RATE;
  const out = new Float32Array(Math.floor(when[x.length - 1] * RATE));
  let i = 0;
  for (let k = 0; k < out.length; k++) {
    const t = k / RATE;
    while (i < x.length - 2 && when[i + 1] < t) i++;
    const p = i + (t - when[i]) / (when[i + 1] - when[i]);
    out[k] = hermite(x, p);
  }
  return out;
}

/**
 * `x` with its loudness held level: each sample divided by the RMS of the `seconds` around it (Hann-weighted,
 * so a slice of a blip loses the swell and fall of the blip but keeps every firing), by no more than `most` dB.
 */
function even(x, seconds, most = 9) {
  const half = Math.round((seconds * RATE) / 2);
  const hop = 64;
  const levels = [];
  for (let c = 0; c < x.length + hop; c += hop) {
    let sum = 0;
    let weights = 0;
    for (let k = Math.max(0, c - half); k < Math.min(x.length, c + half); k++) {
      const w = 0.5 + 0.5 * Math.cos((Math.PI * (k - c)) / half);
      sum += w * x[k] * x[k];
      weights += w;
    }
    levels.push(Math.sqrt(sum / (weights || 1)));
  }
  const mean = Math.sqrt(levels.reduce((a, v) => a + v * v, 0) / levels.length);
  const limit = 10 ** (most / 20);
  return x.map((v, i) => {
    const p = i / hop;
    const k = Math.floor(p);
    const level = levels[k] + (levels[Math.min(levels.length - 1, k + 1)] - levels[k]) * (p - k);
    return v * Math.min(limit, Math.max(1 / limit, mean / (level || mean)));
  });
}

/** A loop evened by `even`, as the loop is heard: its end running on into its start. */
function evenLoop(loop, seconds) {
  const pad = Math.round(seconds * RATE);
  const round = new Float32Array(loop.length + 2 * pad);
  for (let i = 0; i < round.length; i++) round[i] = loop[(i - pad + loop.length * 2) % loop.length];
  return even(round, seconds).slice(pad, pad + loop.length);
}

/** The value of `x` between samples, by a cubic through the four around it. */
function hermite(x, p) {
  const i = Math.floor(p);
  const f = p - i;
  const y0 = x[Math.max(0, i - 1)];
  const y1 = x[i];
  const y2 = x[Math.min(x.length - 1, i + 1)];
  const y3 = x[Math.min(x.length - 1, i + 2)];
  const c1 = 0.5 * (y2 - y0);
  const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  return ((c3 * f + c2) * f + c1) * f + y1;
}

/** How alike two stretches of `x` are, -1 to 1. */
function likeness(x, a, b, n) {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let k = 0; k < n; k++) {
    ab += x[a + k] * x[b + k];
    aa += x[a + k] ** 2;
    bb += x[b + k] ** 2;
  }
  return ab / Math.sqrt(aa * bb || 1);
}

/**
 * A loop from `x`: it starts `fade` seconds in and runs to near the end, ending where what follows is most
 * like what comes before its start (searched over the last `search` seconds), and its last `fade` seconds
 * cross-fade into what led up to its start. A cross-fade between alike stretches keeps their sum's level
 * (equal gain); between unalike ones, their power (equal power). Interleaved channels loop together.
 */
function makeLoop(x, { fade, search = 0, channels = 1 }) {
  const frames = x.length / channels;
  const mono = channels === 1 ? x : Float32Array.from({ length: frames }, (_, i) => (x[2 * i] + x[2 * i + 1]) / 2);
  const n = Math.round(fade * RATE);
  const start = n;
  let end = frames - n;
  let alike = 0;
  if (search > 0) {
    alike = -Infinity;
    const lowest = frames - n - Math.round(search * RATE);
    for (let e = frames - n; e >= lowest; e--) {
      const c = likeness(mono, start - n, e - n, n);
      if (c > alike) [alike, end] = [c, e];
    }
  }
  const length = end - start;
  const out = new Float32Array(length * channels);
  const sameGain = alike > 0.6;
  for (let i = 0; i < length; i++) {
    const into = i - (length - n);
    for (let c = 0; c < channels; c++) {
      const own = x[(start + i) * channels + c];
      if (into < 0) {
        out[i * channels + c] = own;
        continue;
      }
      const u = (into + 0.5) / n;
      const lead = x[(start - n + into) * channels + c];
      const [gOut, gIn] = sameGain ? [Math.cos((u * Math.PI) / 2) ** 2, Math.sin((u * Math.PI) / 2) ** 2] : [Math.cos((u * Math.PI) / 2), Math.sin((u * Math.PI) / 2)];
      out[i * channels + c] = own * gOut + lead * gIn;
    }
  }
  return { loop: out, seconds: length / RATE, alike };
}

/**
 * Pieces joined end to end: each next one starts where it is most like the end of what is already there
 * (searched over its first `search` seconds), cross-faded over `fade` seconds at equal power.
 */
function chain(pieces, fade, search) {
  const n = Math.round(fade * RATE);
  let out = pieces[0];
  for (const next of pieces.slice(1)) {
    let best = 0;
    let alike = -Infinity;
    for (let o = 0; o <= Math.round(search * RATE); o++) {
      const c = likeness(Float32Array.from([...out.subarray(out.length - n), ...next.subarray(o, o + n)]), 0, n, n);
      if (c > alike) [alike, best] = [c, o];
    }
    const joined = new Float32Array(out.length + next.length - best - n);
    joined.set(out.subarray(0, out.length - n));
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      joined[out.length - n + k] = out[out.length - n + k] * Math.cos((u * Math.PI) / 2) + next[best + k] * Math.sin((u * Math.PI) / 2);
    }
    joined.set(next.subarray(best + n), out.length);
    out = joined;
  }
  return out;
}

/** The loop with MARGIN seconds of its own end before it and of its start after it. */
function withMargins(loop, channels = 1) {
  const m = Math.round(MARGIN * RATE) * channels;
  const out = new Float32Array(loop.length + 2 * m);
  out.set(loop.subarray(loop.length - m), 0);
  out.set(loop, m);
  out.set(loop.subarray(0, m), m + loop.length);
  return out;
}

const rms = (x, from = 0, to = x.length) => Math.sqrt(x.subarray(from, to).reduce((sum, v) => sum + v * v, 0) / Math.max(1, to - from));
const db = (v) => 20 * Math.log10(v || 1e-9);

/**
 * Sets the loudness of `x` to `level` dB RMS (measured over `from` to `to`), then rounds off any peak over
 * 0.7 so none goes past 1.
 */
function setLevel(x, level, from, to) {
  const gain = 10 ** (level / 20) / (rms(x, from, to) || 1);
  const knee = 0.7;
  return x.map((v) => {
    const y = Math.abs(v * gain);
    return Math.sign(v) * (y <= knee ? y : knee + (1 - knee) * Math.tanh((y - knee) / (1 - knee)));
  });
}

/** `x`, which starts at `from` seconds in the original, turned up and down by `points`: [seconds in the original, dB]. */
function ride(x, from, points) {
  return x.map((v, i) => {
    const t = from + i / RATE;
    const k = points.findIndex(([at]) => at >= t);
    const gain = k < 0 ? points[points.length - 1][1] : k === 0 ? points[0][1] : points[k - 1][1] + ((points[k][1] - points[k - 1][1]) * (t - points[k - 1][0])) / (points[k][0] - points[k - 1][0]);
    return v * 10 ** (gain / 20);
  });
}

/** Fades the first `inS` and the last `outS` seconds. */
function fadeEnds(x, inS, outS) {
  const a = Math.round(inS * RATE);
  const b = Math.round(outS * RATE);
  return x.map((v, i) => v * Math.min(1, a ? i / a : 1, b ? (x.length - 1 - i) / b : 1));
}

// --- Building

mkdirSync(OUT, { recursive: true });
const sizes = {};
const manifest = { margin: MARGIN, engine: [], road: {} };

for (const layer of ENGINE) {
  const slices = layer.at.map((at) => {
    const readings = track(layer.from, at, layer.rpm);
    if (opts.verbose) console.log(readings.map((q) => `${q.t.toFixed(2)}:${Math.round(q.rpm)}`).join(' '));
    return { at, readings, ...speedOf(readings) };
  });
  const speeds = slices.flatMap(({ at, speed }) => Array.from({ length: 21 }, (_, k) => speed((k / 20) * (at[1] - at[0]))));
  const target = layer.steady ? speeds.reduce((a, b) => a + b, 0) / speeds.length : median(slices.flatMap((s) => s.readings.map((q) => q.rpm)));
  const cycle = 120 / target;
  const pieces = slices.map(({ at, speed }) => {
    const raw = decode(layer.from, at, { filter: ENGINE_FILTER });
    return layer.steady ? holdPitch(raw, speed, target) : raw;
  });
  // A join on the same point of the engine's cycle can keep its level: a cycle and a half is searched for one.
  const made = makeLoop(chain(pieces, Math.max(0.03, cycle), 1.5 * cycle), { fade: Math.max(0.03, cycle), search: 1.5 * cycle });
  const { seconds, alike } = made;
  // Evened over four cycles of the engine: slow enough to keep its beat, quick enough to take out a blip's swell.
  const loop = layer.steady ? evenLoop(made.loop, Math.max(0.1, 4 * cycle)) : made.loop;
  sizes[layer.name] = encode(layer.name, withMargins(setLevel(loop, ENGINE_LEVEL)));
  manifest.engine.push({ file: `${layer.name}.mp3`, rpm: Math.round(target), loop: Number(seconds.toFixed(5)) });
  const fits = slices.map((s) => `${s.kept}/${s.of}`).join(', ');
  console.log(`${layer.name}: ${Math.round(Math.min(...speeds))} to ${Math.round(Math.max(...speeds))} rpm in the original (readings kept ${fits}), ${layer.steady ? 'held at' : 'about'} ${Math.round(target)}; loop ${seconds.toFixed(3)} s, join likeness ${alike.toFixed(2)}`);
}

{
  const readings = track(START.from, [START.at[0] + START.settled - 0.6, START.at[0] + START.settled + 0.6], [800, 1100]);
  const raw = ride(decode(START.from, START.at, { filter: ENGINE_FILTER }), START.at[0], START.ride);
  // Its level is set by its idle where the loops take over, so the two meet at the same loudness.
  const at = Math.round(START.settled * RATE);
  const shaped = fadeEnds(setLevel(raw, ENGINE_LEVEL, at - RATE / 4, at + RATE / 4), 0.005, 0.3);
  sizes.start = encode(START.name, shaped);
  const rpm = Math.round(median(readings.map((q) => q.rpm)));
  manifest.start = { file: `${START.name}.mp3`, length: Number((shaped.length / RATE).toFixed(3)), settled: START.settled, rpm };
  console.log(`start: ${(shaped.length / RATE).toFixed(2)} s, settled at ${START.settled} s at about ${rpm} rpm; catch peaks at ${db(shaped.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toFixed(1)} dB`);
}

for (const bed of BEDS) {
  const channels = bed.stereo ? 2 : 1;
  const raw = decode(bed.from, bed.at, { channels, filter: bed.filter });
  const { loop, seconds } = makeLoop(raw, { fade: bed.fade ?? 0.4, channels });
  sizes[bed.name] = encode(bed.name, withMargins(setLevel(loop, bed.level), channels), channels);
  manifest.road[bed.name] = { file: `${bed.name}.mp3`, loop: Number(seconds.toFixed(5)) };
  console.log(`${bed.name}: loop ${seconds.toFixed(2)} s`);
}

{
  const raw = decode(SPLASH.from, SPLASH.at, { filter: SPLASH.filter });
  const shaped = fadeEnds(setLevel(raw, SPLASH.level), 0.02, 0.6);
  sizes.splash = encode(SPLASH.name, shaped);
  manifest.splash = { file: `${SPLASH.name}.mp3`, length: Number((shaped.length / RATE).toFixed(3)) };
}

writeFileSync(join(ROOT, 'src/audio/recordings.json'), JSON.stringify(manifest, null, 2) + '\n');
const total = Object.values(sizes).reduce((a, b) => a + b, 0);
console.log(`\n${Object.entries(sizes).map(([name, bytes]) => `${name} ${(bytes / 1024).toFixed(0)} kB`).join(', ')}`);
console.log(`${(total / 1024).toFixed(0)} kB in all, in ${OUT}`);

import { describe, expect, it } from 'vitest';
import { createExhaustVoice, type ExhaustInput } from './exhaustVoice';

const RATE = 48000;

/** A seeded generator, so two renders can be compared sample for sample. */
function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Render `seconds` of the note in blocks of `block`, as the audio thread does. */
function render(input: ExhaustInput, seconds: number, block = 128, random = seeded()): Float32Array {
  const voice = createExhaustVoice(RATE, input.rpm, random);
  const all = new Float32Array(Math.round(seconds * RATE));
  for (let at = 0; at < all.length; at += block) voice.render(all.subarray(at, Math.min(all.length, at + block)), input);
  return all;
}

const rms = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);

/** Seconds between thumps: the lag at which the note's loudness best repeats itself. */
function thumpPeriod(x: Float32Array): number {
  const env = new Float32Array(x.length);
  let level = 0;
  for (let i = 0; i < x.length; i++) env[i] = level += (Math.abs(x[i]!) - level) * 0.02;
  let best = 0;
  let bestScore = -Infinity;
  for (let lag = Math.round(RATE * 0.004); lag < RATE * 0.08; lag++) {
    let score = 0;
    for (let i = 0; i + lag < env.length; i += 4) score += env[i]! * env[i + lag]!;
    score /= env.length - lag;
    if (score > bestScore) [best, bestScore] = [lag, score];
  }
  return best / RATE;
}

describe('the exhaust voice', () => {
  it('plays a note that stays within full scale', () => {
    const out = render({ rpm: 3000, throttle: true, mode: 'unequal' }, 1);
    expect(rms(out)).toBeGreaterThan(0.05);
    expect(Math.max(...out.map(Math.abs))).toBeLessThanOrEqual(1);
  });

  it('thumps once for each pulse, two to a revolution, at the revs it is given', () => {
    for (const rpm of [850, 3000]) {
      const gap = 60 / rpm / 2;
      const period = thumpPeriod(render({ rpm, throttle: false, mode: 'equal' }, 1));
      expect(period).toBeGreaterThan(gap * 0.95);
      expect(period).toBeLessThan(gap * 1.05);
    }
  });

  it('is louder on the throttle', () => {
    const off = rms(render({ rpm: 4000, throttle: false, mode: 'unequal' }, 1));
    const on = rms(render({ rpm: 4000, throttle: true, mode: 'unequal' }, 1));
    expect(on).toBeGreaterThan(off * 1.2);
  });

  it('sounds different with the equal-length headers', () => {
    const unequal = render({ rpm: 2500, throttle: false, mode: 'unequal' }, 0.5);
    const equal = render({ rpm: 2500, throttle: false, mode: 'equal' }, 0.5);
    const diff = unequal.map((v, i) => v - equal[i]!);
    expect(rms(diff)).toBeGreaterThan(0.1);
  });

  it('plays the same however the audio is cut into blocks', () => {
    const input: ExhaustInput = { rpm: 5200, throttle: true, mode: 'unequal' };
    const small = render(input, 0.5, 128);
    const large = render(input, 0.5, 1024);
    expect(Array.from(small)).toEqual(Array.from(large));
  });

});

import { describe, expect, it } from 'vitest';
import type { RoadState } from '../engine/model';
import { createRoadVoice, surfaceOf } from './roadVoice';

const RATE = 48000;

function seeded(seed = 7): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROLLING: RoadState = { speed: 25, slide: 0, surface: 'gravel', grounded: true };

/** Render `seconds` in the audio thread's blocks, with the same road throughout. Only the last half is kept, once it has settled. */
function render(road: RoadState | null, seconds = 1, voice = createRoadVoice(RATE, seeded())): Float32Array {
  const all = new Float32Array(Math.round(seconds * RATE));
  for (let at = 0; at < all.length; at += 128) voice.render(all.subarray(at, at + 128), road);
  return all.subarray(all.length / 2);
}

const rms = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);
/** Loudness above a few kHz: the stones' crackle and the scrabble, not the roll or the wind. */
const bright = (x: Float32Array) => rms(x.map((v, i) => v - (x[i - 1] ?? v)));

describe('the tyres and the wind', () => {
  it('are silent off a stage, and standing still', () => {
    expect(rms(render(null))).toBe(0);
    expect(rms(render({ ...ROLLING, speed: 0 }))).toBe(0);
  });

  it('stay within full scale flat out, sliding, in water', () => {
    for (const surface of ['gravel', 'soft', 'water'] as const) {
      const out = render({ speed: 46, slide: 15, surface, grounded: true });
      expect(Math.max(...out.map(Math.abs))).toBeLessThanOrEqual(1);
      expect(rms(out)).toBeGreaterThan(0.02);
    }
  });

  it('grow louder with speed', () => {
    const levels = [5, 15, 30, 46].map((speed) => rms(render({ ...ROLLING, speed })));
    for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThan(levels[i - 1]!);
  });

  it('crackle more when the car slides', () => {
    expect(bright(render({ ...ROLLING, slide: 10 }))).toBeGreaterThan(bright(render(ROLLING)) * 1.5);
  });

  it('crackle less on sand and grass than on loose stones', () => {
    expect(bright(render({ ...ROLLING, surface: 'soft' }))).toBeLessThan(bright(render(ROLLING)) * 0.7);
  });

  it('go quiet under the tyres in the air, and leave only the wind', () => {
    const fast = { ...ROLLING, speed: 40 };
    const aloft = rms(render({ ...fast, grounded: false }));
    expect(aloft).toBeLessThan(rms(render(fast)) * 0.7);
    expect(aloft).toBeGreaterThan(0.005);
  });

  it('splash on the way into water, then wash', () => {
    const voice = createRoadVoice(RATE, seeded());
    render(ROLLING, 0.5, voice);
    const into = new Float32Array(RATE / 10);
    for (let at = 0; at < into.length; at += 128) voice.render(into.subarray(at, at + 128), { ...ROLLING, surface: 'water' });
    const wash = render({ ...ROLLING, surface: 'water' }, 2, voice);
    expect(rms(into)).toBeGreaterThan(rms(wash) * 1.5);
    expect(rms(wash)).toBeGreaterThan(0.02);
  });

  it('fade out rather than stop dead when the stage ends', () => {
    const voice = createRoadVoice(RATE, seeded());
    render(ROLLING, 0.5, voice);
    const first = new Float32Array(128);
    voice.render(first, null);
    expect(rms(first)).toBeGreaterThan(0.01);
    expect(rms(render(null, 1, voice))).toBe(0);
  });

  it('read the surface back from its number on the audio thread', () => {
    expect([0, 1, 2, 1.2, 9, -1].map(surfaceOf)).toEqual(['gravel', 'soft', 'water', 'soft', 'water', 'gravel']);
  });
});

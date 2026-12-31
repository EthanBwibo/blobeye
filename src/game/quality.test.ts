import { describe, expect, it } from 'vitest';
import { QUALITY, QUALITY_CHOICES, SCALE, drawnRatio, levelFor, newScaling, nextQuality, readQuality, stepScaling, type Scaling } from './quality';

describe('the levels', () => {
  it('keep the laptop drawing as standard, and every phone’s old drawing as lite', () => {
    // A laptop at a pixel ratio of 1, and one at 150%, drew this before there were levels.
    expect(drawnRatio('standard', 1)).toBe(1);
    expect(drawnRatio('standard', 1.5)).toBe(1.5);
    expect(QUALITY.standard).toMatchObject({ antialias: true, bush: 1, mostDust: 420, dustRate: 1 });
    // A phone: 0.85 of a pixel for each of the screen's, no smoothing, half the bush and less dust.
    expect(drawnRatio('lite', 2.8125)).toBe(0.85);
    expect(QUALITY.lite).toMatchObject({ antialias: false, bush: 0.5, mostDust: 160, dustRate: 0.45 });
    // And it leaves out what costs a phone most: the glow and the car's shadow from the sun.
    expect(QUALITY.lite).toMatchObject({ bloom: false, shadow: false, shafts: false, reflection: false });
    expect(QUALITY.standard).toMatchObject({ bloom: true, shadow: true, shafts: true, reflection: true });
  });

  it('draw a dense screen more finely as they go up, and never more finely than the screen', () => {
    expect([drawnRatio('lite', 2.8125), drawnRatio('standard', 2.8125), drawnRatio('high', 2.8125)]).toEqual([0.85, 1.5, 2]);
    expect(drawnRatio('high', 1)).toBe(1);
    expect(drawnRatio('standard', 1.25)).toBe(1.25);
  });

  it('shrink with the automatic resolution', () => {
    expect(drawnRatio('standard', 3, 0.6)).toBeCloseTo(0.9);
  });
});

describe('the quality setting', () => {
  it('goes round Auto, High, Standard and Lite', () => {
    let choice = readQuality(null);
    const seen = [choice];
    for (let i = 0; i < 4; i++) seen.push((choice = nextQuality(choice)));
    expect(seen).toEqual(['auto', 'high', 'standard', 'lite', 'auto']);
  });

  it('is Auto when nothing, or nothing it knows, is kept on the device', () => {
    expect(readQuality(null)).toBe('auto');
    expect(readQuality('ultra')).toBe('auto');
    for (const choice of QUALITY_CHOICES) expect(readQuality(choice)).toBe(choice);
  });
});

describe('levelFor', () => {
  it('starts every device on standard', () => {
    // The laptop (Chrome stops counting memory at 8 GB), the S23+, and a browser that says nothing.
    expect(levelFor('auto', { memory: 8, cores: 12 })).toBe('standard');
    expect(levelFor('auto', { memory: 8, cores: 8 })).toBe('standard');
    expect(levelFor('auto', {})).toBe('standard');
  });

  it('starts a weak device on lite: 4 GB or less, or 4 cores or fewer', () => {
    expect(levelFor('auto', { memory: 4, cores: 8 })).toBe('lite');
    expect(levelFor('auto', { memory: 2 })).toBe('lite');
    expect(levelFor('auto', { memory: 8, cores: 4 })).toBe('lite');
    expect(levelFor('auto', { cores: 2 })).toBe('lite');
  });

  it('keeps a level picked by hand, whatever the device', () => {
    expect(levelFor('high', { memory: 2, cores: 2 })).toBe('high');
    expect(levelFor('lite', { memory: 8, cores: 12 })).toBe('lite');
    expect(levelFor('standard', { memory: 1 })).toBe('standard');
  });
});

/** Run the automatic resolution over frames of the times given, and keep the scale after each. */
function run(frames: Iterable<number>, from: Scaling = newScaling()): { scaling: Scaling; scales: number[] } {
  let scaling = from;
  const scales: number[] = [];
  for (const ms of frames) {
    scaling = stepScaling(scaling, ms);
    scales.push(scaling.scale);
  }
  return { scaling, scales };
}
/** `seconds` of frames, each `ms` long, or taking turns through the list. */
function* frames(seconds: number, ...ms: number[]): Generator<number> {
  for (let t = 0, i = 0; t < seconds * 1000; i++) {
    const each = ms[i % ms.length]!;
    t += each;
    yield each;
  }
}
const ON_TIME = 1000 / 60;
const MISSED = 2000 / 60;

describe('the automatic resolution', () => {
  it('leaves a device that keeps up at full size', () => {
    expect(run(frames(120, ON_TIME)).scaling.scale).toBe(1);
    // A 120 Hz screen.
    expect(run(frames(120, 1000 / 120)).scaling.scale).toBe(1);
  });

  it('does not react to a stall or a few slow frames', () => {
    const stall = [...frames(5, ON_TIME), 300, ...frames(5, ON_TIME), 60, 45, 40, 33, ...frames(5, ON_TIME), 4000, ...frames(5, ON_TIME)];
    expect(new Set(run(stall).scales)).toEqual(new Set([1]));
  });

  it('steps down soon after frames keep coming late, and no further than the floor', () => {
    const { scales } = run(frames(60, MISSED));
    // A second and a bit of 30 fps on a 60 Hz screen, and it has come down a step.
    expect(scales[Math.round(1100 / MISSED)]).toBe(1 - SCALE.down);
    expect(scales.at(-1)).toBe(SCALE.floor);
    expect(Math.min(...scales)).toBe(SCALE.floor);
  });

  it('steps down when every other frame is late', () => {
    // 40 fps on a 60 Hz screen: half the frames miss a refresh.
    expect(run(frames(10, ON_TIME, MISSED)).scaling.scale).toBeLessThan(1);
  });

  it('creeps back up a small step at a time once frames stop coming late', () => {
    const down = run(frames(5, MISSED)).scaling;
    expect(down.scale).toBeLessThan(1);
    const { scales } = run(frames(600, ON_TIME), down);
    const steps = scales.map((s, i) => s - (scales[i - 1] ?? down.scale)).filter((d) => d !== 0);
    expect(steps.every((d) => d > 0 && d <= SCALE.up + 1e-9)).toBe(true);
    expect(scales.at(-1)).toBe(1);
  });

  it('does not see-saw on a device that keeps up only below full size', () => {
    // Late at full size, on time a step below it, for ten minutes.
    let scaling = newScaling();
    let [t, late, changes] = [0, 0, 0];
    while (t < 600_000) {
      const ms = scaling.scale > 1 - SCALE.down + 1e-9 ? MISSED : ON_TIME;
      const next = stepScaling(scaling, ms);
      t += ms;
      if (ms === MISSED) late += ms;
      if (next.scale !== scaling.scale) changes++;
      scaling = next;
    }
    // Each try at a larger size comes twice as long after the last, up to a minute apart: a handful in ten minutes, and the frames are rarely late.
    expect(changes).toBeLessThan(40);
    expect(late / t).toBeLessThan(0.05);
  });
});

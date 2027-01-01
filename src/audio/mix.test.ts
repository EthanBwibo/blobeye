import { describe, expect, it } from 'vitest';
import { IDLE_RPM, LIMIT_RPM, type RoadState } from '../engine/model';
import { GRAIN, ROAD, START, VARIATION, attackTime, engineTone, heardRpm, layerWeights, nextDrift, nextGrain, roadMix, splashOf, startGain, startShape, type StartShape } from './mix';
import recordings from './recordings.json';

/** Chance that always says `v`. */
const always = (v: number) => () => v;
/** A run of chance, the same each time. */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const NATIVES = recordings.engine.map((e) => e.rpm);
const IDLE = NATIVES[0]!;

describe('the start', () => {
  const shapes: StartShape[] = [startShape(always(0)), startShape(always(1)), ...Array.from({ length: 200 }, (_, i) => startShape(seeded(i + 1)))];

  it('is silent at the press, fades the crank in over 0.1 to 0.2 s, and is at full volume only at about 0.4 s', () => {
    for (const shape of shapes) {
      expect(startGain(0, shape)).toBe(0);
      expect(shape.fadeIn).toBeGreaterThanOrEqual(0.1);
      expect(shape.fadeIn).toBeLessThanOrEqual(0.2);
      expect(startGain(shape.fadeIn, shape)).toBeCloseTo(START.crank);
      expect(startGain(0.3, shape)).toBeLessThan(1);
      expect(shape.full).toBeGreaterThanOrEqual(0.36);
      expect(shape.full).toBeLessThanOrEqual(0.44);
      expect(startGain(shape.full, shape)).toBe(1);
      expect(startGain(2, shape)).toBe(1);
    }
  });

  it('only ever rises', () => {
    for (const shape of shapes) {
      let last = 0;
      for (let t = 0; t <= 1; t += 0.005) {
        const g = startGain(t, shape);
        expect(g).toBeGreaterThanOrEqual(last);
        last = g;
      }
    }
  });

  it('is a little different each time, within its bounds', () => {
    const fulls = new Set(shapes.map((s) => s.full.toFixed(3)));
    expect(fulls.size).toBeGreaterThan(20);
    for (const shape of shapes) {
      expect(shape.rate).toBeGreaterThanOrEqual(START.rate[0]);
      expect(shape.rate).toBeLessThanOrEqual(START.rate[1]);
      expect(shape.offset).toBeGreaterThanOrEqual(START.offset[0]);
      expect(shape.offset).toBeLessThanOrEqual(START.offset[1]);
    }
  });

  it('hands over to the loops after the recording has settled, not before it has caught', () => {
    expect(recordings.start.settled).toBeGreaterThan(START.full[1] + 1);
    expect(recordings.start.settled + START.handover).toBeLessThan(recordings.start.length);
  });
});

describe('the engine loops', () => {
  it('play the recorded idle at the model idle, and reach the limiter at the limiter', () => {
    expect(heardRpm(IDLE_RPM, IDLE)).toBeCloseTo(IDLE);
    expect(heardRpm(LIMIT_RPM, IDLE)).toBeCloseTo(LIMIT_RPM);
  });

  it('are recorded at rising speeds, the lowest a real idle', () => {
    expect([...NATIVES].sort((a, b) => a - b)).toEqual(NATIVES);
    expect(IDLE).toBeGreaterThan(700);
    expect(IDLE).toBeLessThan(1100);
  });

  it('play one at a time at the speed each was recorded at, and only the two either side between', () => {
    NATIVES.forEach((rpm, i) => {
      const w = layerWeights(rpm, NATIVES);
      expect(w[i]).toBeCloseTo(1);
      expect(w.filter((v) => v > 1e-9)).toHaveLength(1);
    });
    for (let i = 0; i + 1 < NATIVES.length; i++) {
      const mid = Math.sqrt(NATIVES[i]! * NATIVES[i + 1]!);
      const w = layerWeights(mid, NATIVES);
      expect(w[i]).toBeCloseTo(Math.SQRT1_2);
      expect(w[i + 1]).toBeCloseTo(Math.SQRT1_2);
      expect(w.filter((v) => v > 1e-9)).toHaveLength(2);
    }
  });

  it('keep the same power all the way from idle to the limiter', () => {
    for (let rpm = 600; rpm <= 7500; rpm += 37) {
      const w = layerWeights(rpm, NATIVES);
      expect(w.reduce((sum, v) => sum + v * v, 0)).toBeCloseTo(1);
    }
  });

  it('hand over smoothly: each loop rises then falls as the revs climb', () => {
    NATIVES.forEach((_, i) => {
      let peaked = false;
      let last = -1;
      for (let rpm = 500; rpm <= 7500; rpm += 10) {
        const v = layerWeights(rpm, NATIVES)[i]!;
        if (v < last - 1e-12) peaked = true;
        else if (peaked) expect(v).toBeLessThanOrEqual(last + 1e-12);
        last = v;
      }
    });
  });
});

describe('on and off the throttle', () => {
  it('sound the same at idle', () => {
    expect(engineTone(IDLE, false, IDLE)).toEqual(engineTone(IDLE, true, IDLE));
  });

  it('is quieter and duller off the throttle once the revs are up', () => {
    for (const rpm of [2500, 4000, 6500]) {
      const on = engineTone(rpm, true, IDLE);
      const off = engineTone(rpm, false, IDLE);
      expect(off.gain).toBeLessThan(on.gain * 0.75);
      expect(off.cutoff).toBeLessThan(on.cutoff / 2);
    }
  });

  it('grows louder with the revs, and never past full', () => {
    let last = 0;
    for (let rpm = IDLE; rpm <= LIMIT_RPM; rpm += 100) {
      const { gain } = engineTone(rpm, true, IDLE);
      expect(gain).toBeGreaterThanOrEqual(last);
      expect(gain).toBeLessThanOrEqual(1);
      last = gain;
    }
  });
});

describe('the tyres and the wind', () => {
  const road = (more: Partial<RoadState> = {}): RoadState => ({
    speed: 20,
    slide: 0,
    surface: 'gravel',
    grounded: true,
    left: { x: -1, y: -1, z: -5 },
    right: { x: 1, y: -1, z: -5 },
    ...more,
  });

  it('are silent off a stage, and at a standstill', () => {
    expect(Object.values(roadMix(null).level).every((v) => v === 0)).toBe(true);
    expect(Object.values(roadMix(road({ speed: 0 })).level).every((v) => v === 0)).toBe(true);
  });

  it('are each the recording of their surface', () => {
    expect(roadMix(road()).level.gravel).toBeGreaterThan(roadMix(road()).level.tarmac);
    expect(roadMix(road({ surface: 'hard' })).level.tarmac).toBeGreaterThan(roadMix(road({ surface: 'hard' })).level.gravel);
    expect(roadMix(road({ surface: 'water' })).level.water).toBeGreaterThan(0.5);
    expect(roadMix(road({ surface: 'gravel' })).level.water).toBe(0);
    // Soft ground is duller than stones.
    expect(roadMix(road({ surface: 'soft' })).cutoff).toBeLessThan(roadMix(road()).cutoff);
  });

  it('grow louder and a touch faster with speed, and never past full', () => {
    let last = roadMix(road({ speed: 0 }));
    for (let speed = 1; speed <= 50; speed++) {
      const mix = roadMix(road({ speed }));
      expect(mix.level.gravel).toBeGreaterThanOrEqual(last.level.gravel);
      expect(mix.level.wind).toBeGreaterThanOrEqual(last.level.wind);
      expect(mix.rate).toBeGreaterThanOrEqual(last.rate);
      for (const v of Object.values(mix.level)) expect(v).toBeLessThanOrEqual(1);
      last = mix;
    }
    expect(roadMix(road({ speed: 50 })).rate).toBeLessThanOrEqual(ROAD.rate[1]);
  });

  it('skid only when sliding, on the ground, and more the more it slides', () => {
    expect(roadMix(road({ slide: 0 })).level.skid).toBe(0);
    expect(roadMix(road({ slide: 1 })).level.skid).toBe(0);
    expect(roadMix(road({ slide: 4 })).level.skid).toBeGreaterThan(0);
    expect(roadMix(road({ slide: 10 })).level.skid).toBe(1);
    expect(roadMix(road({ slide: 10, grounded: false })).level.skid).toBe(0);
  });

  it('put the wind 3 dB down at top speed', () => {
    expect(20 * Math.log10(roadMix(road({ speed: ROAD.windFullAt })).level.wind)).toBeCloseTo(-3, 5);
  });

  it('go quiet in the air, all but the wind', () => {
    const mix = roadMix(road({ speed: 30, grounded: false }));
    expect(mix.level.gravel + mix.level.tarmac + mix.level.water + mix.level.skid).toBe(0);
    expect(mix.level.wind).toBeGreaterThan(0);
  });
});

describe('the small random changes', () => {
  const draws = [always(0), always(1), always(0.5), ...Array.from({ length: 300 }, (_, i) => seeded(i + 7))];

  it('wander the rate by 1.5% at most, the level by 1 dB at most, towards a new aim every 0.6 to 1.6 s', () => {
    for (const random of draws) {
      const d = nextDrift(random);
      expect(Math.abs(d.rate)).toBeLessThanOrEqual(VARIATION.drift);
      expect(Math.abs(20 * Math.log10(d.gain))).toBeLessThanOrEqual(VARIATION.level + 1e-9);
      expect(d.after).toBeGreaterThanOrEqual(0.6);
      expect(d.after).toBeLessThanOrEqual(1.6);
    }
  });

  it('play each engine loop in stretches of 0.25 to 0.5 s from random points of it, cross-faded in 50 ms', () => {
    for (const { loop } of recordings.engine) {
      // Shorter in a loop too short for them, but still varied, and longer than the fade.
      const lengths = draws.map((random) => nextGrain(random, loop).length);
      expect(Math.min(...lengths)).toBeGreaterThan(2 * GRAIN.fade);
      expect(Math.max(...lengths) / Math.min(...lengths)).toBeGreaterThan(1.9);
      if (loop > 1.2) expect([Math.min(...lengths), Math.max(...lengths)]).toEqual([0.25, 0.5]);
      for (const random of draws) {
        const { offset, length } = nextGrain(random, loop);
        expect(offset).toBeGreaterThanOrEqual(0);
        expect(length).toBeLessThanOrEqual(0.5);
        // The stretch and its fade out, even at 1.6 times the recording's speed, end before the loop's own join.
        expect(offset + length + 1.6 * GRAIN.fade).toBeLessThanOrEqual(loop);
      }
    }
    // Not from the same point each time, and from all over the first half of even the shortest loop.
    const shortest = Math.min(...recordings.engine.map((e) => e.loop));
    const starts = draws.slice(3).map((random) => nextGrain(random, shortest).offset);
    expect(new Set(starts.map((t) => t.toFixed(3))).size).toBeGreaterThan(50);
    expect(Math.max(...starts)).toBeGreaterThan(shortest / 2 - 0.1);
  });

  it('give each new surface an attack of 50 to 120 ms', () => {
    for (const random of draws) {
      const t = attackTime(random);
      expect(t).toBeGreaterThanOrEqual(0.05);
      expect(t).toBeLessThanOrEqual(0.12);
    }
  });

  it('make a splash louder the faster the car goes in, and never past full', () => {
    const mid = always(0.5);
    expect(splashOf(15, mid).gain).toBeGreaterThan(splashOf(3, mid).gain);
    for (const random of draws) {
      for (const speed of [0, 5, 30]) {
        const { gain, rate } = splashOf(speed, random);
        expect(gain).toBeGreaterThan(0);
        expect(gain).toBeLessThanOrEqual(1);
        expect(rate).toBeGreaterThanOrEqual(0.95);
        expect(rate).toBeLessThanOrEqual(1.05);
      }
    }
  });
});

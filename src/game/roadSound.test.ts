import { describe, expect, it } from 'vitest';
import { heardFrom, roadSoundOf, type Ear } from './roadSound';
import { newTrial, type Stage, type Trial } from './stage';
import { STAGES, buildStageOf } from './stages';

const stages = STAGES.map(buildStageOf);

/** A run on `stage` at `progress` along its road, moving at `vx`, `vy` with the nose along +x. */
function at(stage: Stage, progress: number, more: Partial<Trial> = {}, vx = 20, vy = 0): Trial {
  const trial = newTrial(stage);
  return { ...trial, progress, offset: 0, car: { ...trial.car, heading: 0, vx, vy }, ...more };
}

/** A chase camera 6 m behind a car at `x`, `y` with its nose along +x, a little above it, looking at it. */
const behind = (x: number, y: number): Ear => ({ eye: { x: x - 6, y, height: 2 }, target: { x, y, height: 0.5 } });

describe('what the tyres sound like', () => {
  const stage = stages[0]!;
  const hear = (trial: Trial) => roadSoundOf(stage, trial, behind(trial.car.x, trial.car.y));

  it('hears the speed over the ground and the slide either way', () => {
    const road = hear(at(stage, 0, {}, 30, -40));
    expect(road.speed).toBeCloseTo(50);
    expect(road.slide).toBeCloseTo(40);
  });

  it('is loose stones on the murram, soft off the road, water in the ford', () => {
    expect(hear(at(stage, 0)).surface).toBe('gravel');
    expect(hear(at(stage, 0, { offset: stage.halfWidth + 1 })).surface).toBe('soft');
    expect(hear(at(stage, 0, { wet: true })).surface).toBe('water');
  });

  it('is hard on the bridge', () => {
    const { from, to } = stage.hazards.bridge;
    expect(from).toBeGreaterThan(0);
    expect(hear(at(stage, (from + to) / 2)).surface).toBe('hard');
    expect(hear(at(stage, from - 5)).surface).not.toBe('hard');
  });

  it('is soft on sand and mud, stones on a washout and hard on a cattle grid', () => {
    const want = { sand: 'soft', mud: 'soft', washout: 'gravel', grid: 'hard' } as const;
    const seen = new Set<string>();
    for (const s of stages) {
      for (const patch of s.hazards.patches ?? []) {
        if (patch.kind === 'splash') continue;
        expect(roadSoundOf(s, at(s, (patch.from + patch.to) / 2), behind(0, 0)).surface).toBe(want[patch.kind]);
        seen.add(patch.kind);
      }
    }
    // The stages have every kind of patch, so every answer is tried.
    expect([...seen].map((kind) => want[kind as keyof typeof want])).toEqual(expect.arrayContaining(['soft', 'gravel', 'hard']));
  });

  it('is off the ground over a crest', () => {
    expect(hear(at(stage, 0, { airborne: true })).grounded).toBe(false);
    expect(hear(at(stage, 0)).grounded).toBe(true);
  });

  it('hears the tyres from where the camera stands: ahead of a chase camera, below it, left on the left', () => {
    const { left, right } = hear(at(stage, 0));
    // Web Audio's axes: x to the right, y up, z behind the listener.
    expect(left.x).toBeLessThan(0);
    expect(right.x).toBeGreaterThan(0);
    expect(left.x).toBeCloseTo(-right.x);
    for (const tyre of [left, right]) {
      expect(tyre.z).toBeLessThan(-5);
      expect(tyre.y).toBeLessThan(0);
    }
  });
});

describe('a place as the camera hears it', () => {
  const ear: Ear = { eye: { x: 0, y: 0, height: 1 }, target: { x: 10, y: 0, height: 1 } };

  it('puts what is ahead in front, and keeps its distance', () => {
    const p = heardFrom(ear, { x: 4, y: 0, height: 1 });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(-4);
  });

  it('turns with the camera: +y, right of a car facing +x, is to the right, and ahead is behind a camera facing back', () => {
    expect(heardFrom(ear, { x: 0, y: 3, height: 1 }).x).toBeCloseTo(3);
    const back: Ear = { eye: { x: 0, y: 0, height: 1 }, target: { x: -10, y: 0, height: 1 } };
    expect(heardFrom(back, { x: 0, y: 3, height: 1 }).x).toBeCloseTo(-3);
    expect(heardFrom(back, { x: 4, y: 0, height: 1 }).z).toBeCloseTo(4);
  });

  it('puts what is below the camera below, looking down at it', () => {
    const down: Ear = { eye: { x: 0, y: 0, height: 5 }, target: { x: 5, y: 0, height: 0 } };
    const p = heardFrom(down, { x: 0, y: 0, height: 0 });
    expect(p.y).toBeLessThan(0);
    expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(5);
  });
});

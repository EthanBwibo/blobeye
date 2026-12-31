import { describe, expect, it } from 'vitest';
import { roadSoundOf } from './roadSound';
import { newTrial, type Stage, type Trial } from './stage';
import { STAGES, buildStageOf } from './stages';

const stages = STAGES.map(buildStageOf);

/** A run on `stage` at `progress` along its road, moving at `vx`, `vy` with the nose along +x. */
function at(stage: Stage, progress: number, more: Partial<Trial> = {}, vx = 20, vy = 0): Trial {
  const trial = newTrial(stage);
  return { ...trial, progress, offset: 0, car: { ...trial.car, heading: 0, vx, vy }, ...more };
}

describe('what the tyres sound like', () => {
  const stage = stages[0]!;

  it('hears the speed over the ground and the slide either way', () => {
    const road = roadSoundOf(stage, at(stage, 0, {}, 30, -40));
    expect(road.speed).toBeCloseTo(50);
    expect(road.slide).toBeCloseTo(40);
  });

  it('is loose stones on the murram, soft off the road, water in the ford', () => {
    expect(roadSoundOf(stage, at(stage, 0)).surface).toBe('gravel');
    expect(roadSoundOf(stage, at(stage, 0, { offset: stage.halfWidth + 1 })).surface).toBe('soft');
    expect(roadSoundOf(stage, at(stage, 0, { wet: true })).surface).toBe('water');
  });

  it('is soft on sand and mud, and stones on a washout or a cattle grid', () => {
    const want = { sand: 'soft', mud: 'soft', washout: 'gravel', grid: 'gravel' } as const;
    const seen = new Set<string>();
    for (const s of stages) {
      for (const patch of s.hazards.patches ?? []) {
        if (patch.kind === 'splash') continue;
        expect(roadSoundOf(s, at(s, (patch.from + patch.to) / 2)).surface).toBe(want[patch.kind]);
        seen.add(patch.kind);
      }
    }
    // The stages have both kinds of patch, so both answers are tried.
    expect([...seen].map((kind) => want[kind as keyof typeof want])).toEqual(expect.arrayContaining(['soft', 'gravel']));
  });

  it('is off the ground over a crest', () => {
    expect(roadSoundOf(stage, at(stage, 0, { airborne: true })).grounded).toBe(false);
    expect(roadSoundOf(stage, at(stage, 0)).grounded).toBe(true);
  });
});

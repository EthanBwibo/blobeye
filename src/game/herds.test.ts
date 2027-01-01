import { describe, expect, it } from 'vitest';
import { PLAINS, PLAINS_CLEAR, plainsOf } from './herds';
import { growScenery, roadFrame } from './scenery';
import { STAGES, buildStageOf } from './stages';
import type { Stage } from './stage';

/** How far a point is from the middle of the road, the run-outs included. */
function fromRoad(stage: Stage, x: number, y: number): number {
  let nearest = Infinity;
  for (let d = -400; d <= stage.length + 400; d += 1) {
    const at = roadFrame(stage, d);
    nearest = Math.min(nearest, Math.hypot(at.x - x, at.y - y));
  }
  return nearest;
}

describe('the plains', () => {
  for (const def of STAGES) {
    const stage = buildStageOf(def);
    const trees = growScenery(stage, def.bush).trees;
    const plains = plainsOf(stage, PLAINS[def.id] ?? [], trees);

    it(`${def.name} has animals, none of them near the road`, () => {
      expect(plains.animals.length).toBeGreaterThan(5);
      for (const a of plains.animals) expect(fromRoad(stage, a.x, a.y)).toBeGreaterThan(stage.halfWidth + PLAINS_CLEAR - 4 + a.roam);
    });

    it(`${def.name}'s giraffe browse at a thorn tree`, () => {
      const giraffe = plains.animals.filter((a) => a.kind === 'giraffe');
      expect(giraffe.length).toBeGreaterThan(0);
      for (const g of giraffe) expect(Math.min(...trees.map((t) => Math.hypot(t.x - g.x, t.y - g.y) - t.r))).toBeLessThan(2);
    });

    it(`${def.name}'s plains are the same on every run`, () => {
      expect(plainsOf(stage, PLAINS[def.id] ?? [], trees)).toEqual(plains);
    });
  }

  it('puts a herder with the zebu, and only with them', () => {
    const def = STAGES.find((s) => s.id === 'roysambu')!;
    const stage = buildStageOf(def);
    const plains = plainsOf(stage, PLAINS[def.id]!, growScenery(stage, def.bush).trees);
    expect(plains.herders.length).toBe(PLAINS[def.id]!.filter((h) => h.herder).length);
    const zebu = plains.animals.filter((a) => a.kind === 'zebu');
    for (const h of plains.herders) expect(Math.min(...zebu.map((z) => Math.hypot(z.x - h.x, z.y - h.y)))).toBeLessThan(25);
  });

  it('keeps the ostrich in the open, pacing, and the grazers still', () => {
    const def = STAGES.find((s) => s.id === 'roysambu')!;
    const stage = buildStageOf(def);
    const plains = plainsOf(stage, PLAINS[def.id]!, growScenery(stage, def.bush).trees);
    for (const a of plains.animals) expect(a.roam > 0).toBe(a.kind === 'ostrich');
  });
});

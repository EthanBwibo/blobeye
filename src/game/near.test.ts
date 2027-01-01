import { describe, expect, it } from 'vitest';
import { cellOf, gridOf, nearCell } from './near';
import { growGrass, roadFrame, scatter } from './scenery';
import { buildStage } from './stage';

describe('what is near', () => {
  const random = scatter(7);
  const items = Array.from({ length: 3000 }, () => ({ x: (random() - 0.5) * 2000, y: (random() - 0.5) * 2000 }));
  const grid = gridOf(items, 40);

  it('holds everything within reach of anywhere in the cell, so it need not be found again until the cell changes', () => {
    for (const [x, y] of [[0, 0], [123.4, -567.8], [-39.9, 39.9], [799, 1]] as const) {
      const near = new Set(nearCell(grid, items, x, y, 90));
      const cell = cellOf(grid, x, y);
      for (let k = 0; k < 40; k++) {
        // Any point in the same cell
        const [px, py] = [Math.floor(x / 40) * 40 + random() * 40, Math.floor(y / 40) * 40 + random() * 40];
        expect(cellOf(grid, px, py)).toBe(cell);
        items.forEach((item, i) => {
          if (Math.hypot(item.x - px, item.y - py) <= 90) expect(near.has(i)).toBe(true);
        });
      }
    }
  });

  it('leaves out what is far, and keeps the order things were placed in', () => {
    const near = nearCell(grid, items, 0, 0, 90);
    expect(near.length).toBeGreaterThan(0);
    expect(near.length).toBeLessThan(items.length / 20);
    for (const i of near) expect(Math.hypot(items[i]!.x - 20, items[i]!.y - 20)).toBeLessThanOrEqual(90 + 40 * Math.SQRT1_2 + 1e-9);
    expect([...near].sort((a, b) => a - b)).toEqual(near);
  });
});

describe('grass along the road', () => {
  const stage = buildStage();
  const line = Array.from({ length: Math.ceil(stage.length / 2) + 1 }, (_, i) => roadFrame(stage, i * 2));

  it('grows clumps on both sides of the road and none on it', () => {
    const clumps = growGrass(stage);
    expect(clumps.length).toBeGreaterThan(1000);
    let left = 0;
    for (const clump of clumps.filter((_, i) => i % 7 === 0)) {
      let nearest = Infinity;
      let side = 0;
      for (const p of line) {
        const gap = Math.hypot(clump.x - p.x, clump.y - p.y);
        if (gap < nearest) [nearest, side] = [gap, Math.sign((clump.x - p.x) * p.right[0] + (clump.y - p.y) * p.right[1])];
      }
      expect(nearest).toBeGreaterThan(stage.halfWidth);
      if (side < 0) left++;
    }
    expect(left / Math.ceil(clumps.length / 7)).toBeGreaterThan(0.35);
  });

  it('grows fewer for a lighter level', () => {
    expect(growGrass(stage, 0.5).length).toBeLessThan(growGrass(stage).length * 0.6);
  });
});

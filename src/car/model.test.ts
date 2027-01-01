import { describe, expect, it } from 'vitest';
import { DOOR_HALF_WIDTH, WHEELS, bodyHalfWidth, lerpAt } from './model';

describe('lerpAt', () => {
  const line = [[10, 0], [0, 4], [-10, 2]] as const;
  it('returns traced points exactly and blends between them', () => {
    expect(lerpAt(line, 0)).toBe(4);
    expect(lerpAt(line, 5)).toBeCloseTo(2);
    expect(lerpAt(line, -5)).toBeCloseTo(3);
  });
  it('holds the end values beyond the nose and tail', () => {
    expect(lerpAt(line, 99)).toBe(0);
    expect(lerpAt(line, -99)).toBe(2);
  });
});

describe('body width', () => {
  it('keeps the shell to the door width, the arches left out', () => {
    expect(bodyHalfWidth(WHEELS.frontZ)).toBe(DOOR_HALF_WIDTH);
    expect(bodyHalfWidth(49.9)).toBeLessThan(DOOR_HALF_WIDTH);
  });
});

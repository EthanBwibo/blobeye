import { describe, expect, it } from 'vitest';
import { PLATE_WORDS, pickPlate } from './plates';

describe('number plates', () => {
  it('carry one of the ten words, each as likely as the others', () => {
    expect(PLATE_WORDS).toHaveLength(10);
    expect(new Set(PLATE_WORDS).size).toBe(10);
    PLATE_WORDS.forEach((word, i) => expect(pickPlate((i + 0.5) / 10)).toBe(word));
  });
  it('always carry a word, whatever the dice say', () => {
    for (const roll of [0, 0.999999, 1, 5, -1, NaN]) expect(PLATE_WORDS).toContain(pickPlate(roll));
  });
  it('carry words short enough to read, in plate letters', () => {
    for (const word of PLATE_WORDS) expect(word).toMatch(/^[A-Z0-9 ]{4,7}$/);
  });
});

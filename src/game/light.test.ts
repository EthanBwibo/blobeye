import { describe, expect, it } from 'vitest';
import { LIGHTS, LIGHT_CHOICES, lightFor, nextLight, readLightChoice } from './light';

describe('the time of day setting', () => {
  it('goes round Random, Dawn, Midday, Dusk and Night', () => {
    let choice = readLightChoice(null);
    const seen = [choice];
    for (let i = 0; i < 5; i++) seen.push((choice = nextLight(choice)));
    expect(seen).toEqual(['random', 'dawn', 'midday', 'dusk', 'night', 'random']);
  });

  it('is Random when nothing, or nothing it knows, is kept on the device', () => {
    expect(readLightChoice(null)).toBe('random');
    expect(readLightChoice('noon')).toBe('random');
    for (const choice of LIGHT_CHOICES) expect(readLightChoice(choice)).toBe(choice);
  });

  it('gives every run the light chosen, or on Random any of the four', () => {
    for (const light of LIGHTS) for (const roll of [0, 0.3, 0.6, 0.9]) expect(lightFor(light, roll)).toBe(light);
    expect([0, 0.3, 0.6, 0.9].map((roll) => lightFor('random', roll))).toEqual(['dawn', 'midday', 'dusk', 'night']);
  });
});

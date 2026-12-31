/**
 * The time of day on the stage, picked afresh for each run. Pure data: the colours for each are in
 * `rally.css`, under `#rally[data-light]`; they are the things' own colours, which the light below then
 * falls on and the grade finishes.
 */

export const LIGHTS = ['dawn', 'midday', 'dusk', 'night'] as const;
export type Light = (typeof LIGHTS)[number];

/** The light for a roll of the dice from 0 up to (not including) 1. */
export function pickLight(roll: number): Light {
  const safe = Number.isFinite(roll) ? Math.min(0.999999, Math.max(0, roll)) : 0;
  return LIGHTS[Math.floor(safe * LIGHTS.length)]!;
}

/** The setting in the drawer: a time of day for every run, or Random for one picked afresh each run. In the order the button goes round them. */
export const LIGHT_CHOICES = ['random', ...LIGHTS] as const;
export type LightChoice = (typeof LIGHT_CHOICES)[number];
export const LIGHT_NAMES: Record<LightChoice, string> = { random: 'Random', dawn: 'Dawn', midday: 'Midday', dusk: 'Dusk', night: 'Night' };

export const nextLight = (choice: LightChoice): LightChoice => LIGHT_CHOICES[(LIGHT_CHOICES.indexOf(choice) + 1) % LIGHT_CHOICES.length]!;

/** The setting kept on the device. Anything else, or nothing, is Random. */
export const readLightChoice = (stored: string | null): LightChoice => LIGHT_CHOICES.find((choice) => choice === stored) ?? 'random';

/** The light for a run: the one chosen, or for Random the one a roll of the dice picks (`pickLight`). */
export const lightFor = (choice: LightChoice, roll: number): Light => (choice === 'random' ? pickLight(roll) : choice);

export interface Sky {
  /** Which way the sun is, as x, height and z in the drawing. It need not be one long. At night it is the moon. */
  sun: readonly [number, number, number];
  /** Where the haze starts to take things, and where it has taken them, in metres. */
  fog: { near: number; far: number };
  /** Dark enough that the road is only seen in the headlights. */
  dark: boolean;
  /**
   * How strongly the sun (the moon at night) lights what faces it, and how strongly the sky lights everything
   * from above, as a share of the sky's own brightness. Set so the flat ground comes out near its own colour.
   */
  sunlight: number;
  skylight: number;
  /** How many times brighter than white the sun's disc is drawn, so it glows. */
  sunGlow: number;
  /** How strongly its light shows in the air as shafts, where something stands in front of it: 0 for none. */
  shafts: number;
  grade: Grade;
}

/**
 * The finish on the picture for a time of day (`post.ts`): lift raises the shadows towards a colour, gain
 * scales the highlights, gamma bends the middle, each per red, green and blue; then saturation, the dark at
 * the corners, and how strongly what is brighter than white glows.
 */
export interface Grade {
  lift: readonly [number, number, number];
  gamma: readonly [number, number, number];
  gain: readonly [number, number, number];
  saturation: number;
  vignette: number;
  bloom: number;
}

export const SKIES: Record<Light, Sky> = {
  // Low in the east, with mist still on the plain: cool in the shade, pink where the sun reaches.
  dawn: {
    sun: [-0.7, 0.12, 0.6], fog: { near: 50, far: 420 }, dark: false, sunlight: 3.2, skylight: 0.88, sunGlow: 4, shafts: 0.8,
    grade: { lift: [0.02, 0.025, 0.05], gamma: [1, 1, 1.02], gain: [1.04, 0.99, 0.97], saturation: 1.04, vignette: 0.22, bloom: 0.55 },
  },
  // Overhead, and clear to the hills: hard light, a little more colour.
  midday: {
    sun: [0.25, 0.92, -0.3], fog: { near: 90, far: 760 }, dark: false, sunlight: 2.1, skylight: 0.5, sunGlow: 2, shafts: 0,
    grade: { lift: [0, 0.005, 0.015], gamma: [1, 1, 1], gain: [1.02, 1.01, 1], saturation: 1.08, vignette: 0.15, bloom: 0.3 },
  },
  // Low in the west: the stage as it was first drawn, warmer in the light, teal in the shade.
  dusk: {
    sun: [0.6, 0.17, -0.75], fog: { near: 70, far: 560 }, dark: false, sunlight: 3.4, skylight: 0.85, sunGlow: 5, shafts: 0.4,
    grade: { lift: [0.0, 0.015, 0.03], gamma: [1.02, 1, 0.98], gain: [1.03, 1, 0.95], saturation: 1.04, vignette: 0.25, bloom: 0.6 },
  },
  // A moon over the hills, and the dark coming in close: blue, and the lamps glow.
  night: {
    sun: [0.35, 0.45, 0.7], fog: { near: 55, far: 430 }, dark: true, sunlight: 0.9, skylight: 0.6, sunGlow: 1.5, shafts: 0,
    grade: { lift: [0.004, 0.008, 0.02], gamma: [0.98, 1, 1.04], gain: [0.96, 1, 1.08], saturation: 0.85, vignette: 0.32, bloom: 1 },
  },
};

/**
 * How strongly the headlights light the road: full at night with them on, a faint wash by day (they are
 * there, but the sun is brighter), and nothing with them off.
 */
export function lampStrength(light: Light, on: boolean): number {
  if (!on) return 0;
  return SKIES[light].dark ? 1 : 0.06;
}

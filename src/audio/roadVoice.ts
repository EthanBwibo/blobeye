import type { RoadState, RoadSurface } from '../engine/model';

/**
 * The tyres and the wind, synthesised: no recordings. Stones are short clicks of noise, more of them the faster
 * the car goes and the more it slides; under them a low roll of the tyres; over them the wind, rising with the
 * square of the speed; in water, a wash, and a splash on the way in. Pure: `random` is the only noise.
 *
 * The numbers in `ROAD` are guesses, to be tuned by ear.
 */
export const ROAD = {
  /** Speed at which the wind and the roll reach their full level, m/s (the car's top speed). */
  fullSpeed: 46,
  wind: { level: 0.2, lowHz: 250, highHz: 1650 },
  roll: { level: 0.32, hz: 110, fullAt: 25 },
  /** Stones flicked by the tyres, per second: a base, more per m/s of speed and per m/s of slide. */
  stones: {
    gravel: { base: 40, perSpeed: 28, perSlide: 140, level: 0.5, lowHz: 700, highHz: 4800, decayMs: 1.4 },
    soft: { base: 6, perSpeed: 5, perSlide: 45, level: 0.3, lowHz: 200, highHz: 1400, decayMs: 3 },
  },
  /** The hiss of tyres scrabbling sideways. */
  scrabble: { level: 0.25, fullAt: 8, hz: 2200 },
  /** How much louder the stones are, fully sideways: the tyres throw them, not roll over them. */
  slideStones: 0.8,
  water: { level: 0.42, hz: 750, fullAt: 12, splash: 0.9, splashSeconds: 0.5 },
  /** How much of the roll each surface keeps. */
  rollOn: { gravel: 1, soft: 0.6, water: 0.3 } satisfies Record<RoadSurface, number>,
  /** How fast speed, slide and the surface are followed, in seconds, so nothing clicks. */
  follow: 0.04,
  crossfade: 0.08,
} as const;

export const SURFACE_CODE: Record<RoadSurface, number> = { gravel: 0, soft: 1, water: 2 };
const SURFACE_OF = (['gravel', 'soft', 'water'] as const satisfies RoadSurface[]);

export interface RoadVoice {
  /** Fill `out` with the next samples. Null, as off a stage, fades to silence. */
  render(out: Float32Array, road: RoadState | null): void;
}

/** A one-pole low-pass coefficient for a cutoff in Hz. */
const pole = (hz: number, rate: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function createRoadVoice(sampleRate: number, random: () => number = Math.random): RoadVoice {
  const follow = pole(1 / (2 * Math.PI * ROAD.follow), sampleRate);
  const fade = pole(1 / (2 * Math.PI * ROAD.crossfade), sampleRate);
  const splashDecay = Math.exp(-1 / (ROAD.water.splashSeconds * sampleRate));
  const rollPole = pole(ROAD.roll.hz, sampleRate);
  const windFloor = pole(80, sampleRate);
  const scrabblePole = pole(ROAD.scrabble.hz, sampleRate);
  const waterPole = pole(ROAD.water.hz, sampleRate);
  const stoneDecay = {
    gravel: Math.exp(-1 / ((ROAD.stones.gravel.decayMs / 1000) * sampleRate)),
    soft: Math.exp(-1 / ((ROAD.stones.soft.decayMs / 1000) * sampleRate)),
  };

  // What is followed, smoothly.
  let speed = 0;
  let slide = 0;
  let ground = 1;
  const weight = [1, 0, 0];
  let wasWater = false;
  let splash = 0;
  // Filters.
  let windLow = 0;
  let windBase = 0;
  let roll = 0;
  let stone = 0;
  let stoneLow = 0;
  let stoneHigh = 0;
  let scrabbleLow = 0;
  let wash = 0;
  let gust = random() * 6.28;

  return {
    render(out, road) {
      const target = road ?? { speed: 0, slide: 0, surface: 'gravel', grounded: true };
      const code = SURFACE_CODE[target.surface];
      const water = target.surface === 'water';
      if (water && !wasWater) splash = Math.max(splash, clamp01(target.speed / 20));
      wasWater = water;

      // Stopped and quiet: nothing to work out.
      if (speed < 0.01 && target.speed < 0.01 && splash < 1e-4) {
        out.fill(0);
        return;
      }

      const g = ROAD.stones.gravel;
      const s = ROAD.stones.soft;
      // The filters that move with speed and surface are set once a block: they change too slowly to need more.
      const windPole = pole(ROAD.wind.lowHz + (ROAD.wind.highHz - ROAD.wind.lowHz) * clamp01(speed / ROAD.fullSpeed), sampleRate);
      const stoneTop = pole(weight[0]! * g.highHz + (1 - weight[0]!) * s.highHz, sampleRate);
      const stoneBottom = pole(weight[0]! * g.lowHz + (1 - weight[0]!) * s.lowHz, sampleRate);
      for (let i = 0; i < out.length; i++) {
        speed += (target.speed - speed) * follow;
        slide += (Math.abs(target.slide) - slide) * follow;
        ground += ((target.grounded ? 1 : 0) - ground) * follow;
        for (let k = 0; k < 3; k++) weight[k]! += ((k === code ? 1 : 0) - weight[k]!) * fade;
        const [wGravel, wSoft, wWater] = weight as [number, number, number];
        const pace = clamp01(speed / ROAD.fullSpeed);

        // Wind: noise, brighter and louder with speed, gusting slowly.
        gust += (2 * Math.PI * 0.27) / sampleRate;
        const n = random() * 2 - 1;
        windLow += (n - windLow) * windPole;
        windBase += (windLow - windBase) * windFloor;
        const windLevel = ROAD.wind.level * pace * pace * (0.8 + 0.2 * Math.sin(gust + Math.sin(gust * 0.37)));
        let sum = (windLow - windBase) * windLevel * 3;

        // The tyres rolling: a low rumble.
        roll += (random() * 2 - 1 - roll) * rollPole;
        const rollOn = wGravel * ROAD.rollOn.gravel + wSoft * ROAD.rollOn.soft + wWater * ROAD.rollOn.water;
        sum += roll * ROAD.roll.level * clamp01(speed / ROAD.roll.fullAt) * rollOn * ground * 6;

        // Stones: each one a click of noise that dies away in a millisecond or so.
        const rate = (wGravel * (g.base + g.perSpeed * speed + g.perSlide * slide) + wSoft * (s.base + s.perSpeed * speed + s.perSlide * slide)) * ground * Math.min(1, speed / 2);
        if (random() < rate / sampleRate) stone = Math.max(stone, 0.35 + 0.65 * random());
        stone *= wGravel * stoneDecay.gravel + (1 - wGravel) * stoneDecay.soft;
        const crack = stone * (random() * 2 - 1);
        stoneLow += (crack - stoneLow) * stoneTop;
        stoneHigh += (stoneLow - stoneHigh) * stoneBottom;
        const sideways = clamp01(slide / ROAD.scrabble.fullAt);
        sum += (stoneLow - stoneHigh) * (wGravel * g.level + wSoft * s.level) * (1 + ROAD.slideStones * sideways) * 2.5;

        // Sliding: a hiss of scrabbling tyres.
        scrabbleLow += (n - scrabbleLow) * scrabblePole;
        sum += (n - scrabbleLow) * ROAD.scrabble.level * sideways * (wGravel + 0.6 * wSoft) * ground;

        // Water: a wash with speed, and the splash going in.
        wash += (random() * 2 - 1 - wash) * waterPole;
        sum += wash * (ROAD.water.level * wWater * clamp01(speed / ROAD.water.fullAt) * 4 + splash * ROAD.water.splash * 4);
        sum += n * splash * ROAD.water.splash * 0.25;
        splash *= splashDecay;

        out[i] = Math.tanh(sum);
      }
    },
  };
}

/** The surface a worklet parameter names. */
export const surfaceOf = (code: number): RoadSurface => SURFACE_OF[Math.round(Math.min(2, Math.max(0, code)))]!;

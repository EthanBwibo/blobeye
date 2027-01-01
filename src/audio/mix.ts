/**
 * The numbers behind the recorded sound (`sound.ts` plays it): the start's fade, which engine loops play at a
 * speed and how fast, how the throttle colours them, and how loud each tyre and wind recording is on each
 * surface at each speed, with the small random changes that keep a loop from sounding like one. Pure: chance
 * comes in as `random`, so a test can pin it.
 */
import { IDLE_RPM, LIMIT_RPM, type RoadState, type RoadSurface } from '../engine/model';

/** Chance, 0 to 1, as `Math.random` gives it. */
export type Random = () => number;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const between = ([lo, hi]: readonly [number, number], random: Random): number => lo + (hi - lo) * random();
/** 0 at `from`, 1 at `to`, eased at both ends. */
const smoothstep = (from: number, to: number, v: number): number => {
  const x = clamp((v - from) / (to - from), 0, 1);
  return x * x * (3 - 2 * x);
};

// --- The start

/**
 * The start, played from the recording of a real one: the crank fades in, then the catch brings it up to full
 * volume. Each start is picked within these bounds, so no two are quite alike.
 */
export const START = {
  /** Seconds the crank takes to fade in from silence. */
  fadeIn: [0.1, 0.2],
  /** How loud the crank is let in, before the catch. */
  crank: 0.5,
  /** Seconds from the press to full volume: the catch is under way by then. */
  full: [0.36, 0.44],
  /** Seconds into the recording each start begins, for a crank a little shorter or longer. */
  offset: [0, 0.04],
  /** How fast the recording plays: a slightly quicker or slower crank and catch. */
  rate: [0.98, 1.02],
  /** Seconds over which the recording hands over to the loops, from where it has settled. */
  handover: 0.6,
  /** Seconds the revs take to settle from the recording's to the loops' idle after the handover. */
  settle: 0.8,
} as const satisfies Record<string, number | readonly [number, number]>;

/** One start's own timing, picked by `startShape`. */
export interface StartShape {
  fadeIn: number;
  full: number;
  offset: number;
  rate: number;
}

export function startShape(random: Random): StartShape {
  return { fadeIn: between(START.fadeIn, random), full: between(START.full, random), offset: between(START.offset, random), rate: between(START.rate, random) };
}

/** How loud the start is `t` seconds after the press, 0 to 1: the crank fading in, then rising to full with the catch. */
export function startGain(t: number, shape: StartShape): number {
  if (t <= 0) return 0;
  if (t < shape.fadeIn) return START.crank * smoothstep(0, shape.fadeIn, t);
  return START.crank + (1 - START.crank) * smoothstep(shape.fadeIn, shape.full, t);
}

// --- The engine

/**
 * The engine speed the loops are played at for the model's revs. The loops' idle is the real STI's own, so
 * the model's idle plays it at the speed it was recorded at, and the limiter still comes at the limiter.
 */
export function heardRpm(rpm: number, idle: number): number {
  return idle + ((rpm - IDLE_RPM) * (LIMIT_RPM - idle)) / (LIMIT_RPM - IDLE_RPM);
}

/**
 * The engine's loops are short (the shortest under a second), and one played round and round is heard to
 * pulse in step with itself. So each is played as stretches from random points of it, `length` seconds of
 * the recording each, every one cross-faded into the next at equal power over `fade` seconds. A stretch
 * ends before the loop does: its own join, where the end of one rev meets the start of another, is never heard.
 */
export const GRAIN = { length: [0.25, 0.5], fade: 0.05 } as const;

/**
 * Where in a loop `seconds` long the next stretch starts, and how many seconds of the recording it plays
 * before the next takes over. Its fade out runs on past that, at up to 1.6 times the recording's speed, and
 * still ends before the loop does. In a loop too short for a stretch of the longest to be at most half of
 * what is left, every stretch is shortened alike, so each can still start from anywhere in at least the
 * first half of the loop, and their lengths still vary.
 */
export function nextGrain(random: Random, seconds: number): { offset: number; length: number } {
  const room = seconds - 2 * GRAIN.fade;
  const length = between(GRAIN.length, random) * Math.min(1, room / 2 / GRAIN.length[1]);
  return { offset: random() * (room - length), length };
}

/**
 * How loud each loop plays at `rpm`, given the speeds they were recorded at, slowest first. Two at most
 * sound at once: the pair either side, cross-faded at equal power over the ratio between their speeds,
 * as different recordings add in power, not in step.
 */
export function layerWeights(rpm: number, natives: readonly number[]): number[] {
  const weights = natives.map(() => 0);
  const above = natives.findIndex((n) => n > rpm);
  if (above === 0) weights[0] = 1;
  else if (above < 0) weights[natives.length - 1] = 1;
  else {
    const [lo, hi] = [natives[above - 1]!, natives[above]!];
    const x = Math.log(rpm / lo) / Math.log(hi / lo);
    weights[above - 1] = Math.cos((x * Math.PI) / 2);
    weights[above] = Math.sin((x * Math.PI) / 2);
  }
  return weights;
}

/** How the throttle colours the engine. A guess, to be tuned by ear. */
export const LOAD = {
  /** The engine's volume at idle and at the limiter, on the throttle. */
  idleLevel: 0.55,
  limitLevel: 1,
  /** Off the throttle above idle the engine is this much quieter, reached this many rpm above idle. */
  offLevel: 0.55,
  offFullAt: 1500,
  /** The low-pass: wide open on the throttle; off it, closed down to this plus a share of the revs, in Hz. */
  openHz: 12000,
  offHz: 700,
  offPerRpm: 0.4,
} as const;

/**
 * The engine's volume and the low-pass it plays through, at `rpm` (as heard) with the throttle on or off.
 * At idle the two are the same: idling is off the throttle.
 */
export function engineTone(rpm: number, throttle: boolean, idle: number): { gain: number; cutoff: number } {
  const x = clamp((rpm - idle) / (LIMIT_RPM - idle), 0, 1);
  const on = LOAD.idleLevel + (LOAD.limitLevel - LOAD.idleLevel) * x;
  if (throttle) return { gain: on, cutoff: LOAD.openHz };
  const off = smoothstep(0, LOAD.offFullAt, rpm - idle);
  return { gain: on * (1 - (1 - LOAD.offLevel) * off), cutoff: LOAD.openHz + (LOAD.offHz + LOAD.offPerRpm * rpm - LOAD.openHz) * off };
}

// --- The tyres and the wind

/** The recordings under the tyres and around the car. */
export type Bed = 'gravel' | 'tarmac' | 'water' | 'skid' | 'wind';

/** How the tyres and the wind are mixed. Guesses, to be tuned by ear. */
export const ROAD = {
  /** How much of each recording each surface is: the crunch of stones, the roar of a smooth road, the wash of water. */
  beds: {
    gravel: { gravel: 1, tarmac: 0.35, water: 0 },
    soft: { gravel: 0.22, tarmac: 0.6, water: 0 },
    hard: { gravel: 0.05, tarmac: 1, water: 0 },
    water: { gravel: 0, tarmac: 0.15, water: 1 },
  } satisfies Record<RoadSurface, Record<'gravel' | 'tarmac' | 'water', number>>,
  /** The low-pass over the tyres on each surface, in Hz: soft ground is duller. */
  cutoff: { gravel: 10000, soft: 1600, hard: 7000, water: 5000 } satisfies Record<RoadSurface, number>,
  /** The tyres are at full volume at this speed, m/s, and fade in from standing below it. */
  fullAt: 25,
  /** How fast the tyre recordings play at a standstill and at `fullAt`: a little lower slow, their own pace at speed. */
  rate: [0.82, 1.05],
  /** Sideways speed at which the skid starts to be heard, and is at full volume, m/s. */
  skid: [1.5, 8],
  /** The wind: at its loudest at the car's top speed, m/s, rising with the square of the speed. */
  windFullAt: 46,
  /** How far under the other recordings the wind sits at its loudest, in dB. */
  windDb: -3,
  windRate: [0.85, 1.1],
} as const;

/** How loud each recording should be, and the speed and colour of the tyres'. */
export interface RoadMix {
  level: Record<Bed, number>;
  /** The playback rate of the tyre recordings, before their drift. */
  rate: number;
  windRate: number;
  /** The low-pass over the tyres, in Hz. */
  cutoff: number;
}

/** The mix for the car on a stage; off a stage (null), silence. In the air the tyres go quiet and the wind does not. */
export function roadMix(road: RoadState | null): RoadMix {
  if (!road) return { level: { gravel: 0, tarmac: 0, water: 0, skid: 0, wind: 0 }, rate: 1, windRate: 1, cutoff: ROAD.cutoff.gravel };
  const pace = clamp(road.speed / ROAD.fullAt, 0, 1);
  const tyres = road.grounded ? pace ** 0.8 : 0;
  const share = ROAD.beds[road.surface];
  const windPace = clamp(road.speed / ROAD.windFullAt, 0, 1);
  return {
    level: {
      gravel: share.gravel * tyres,
      tarmac: share.tarmac * tyres,
      water: share.water * (road.grounded ? smoothstep(0, 6, road.speed) : 0),
      skid: road.grounded && road.surface !== 'water' ? smoothstep(ROAD.skid[0], ROAD.skid[1], road.slide) : 0,
      wind: windPace * windPace * 10 ** (ROAD.windDb / 20),
    },
    rate: ROAD.rate[0] + (ROAD.rate[1] - ROAD.rate[0]) * pace,
    windRate: ROAD.windRate[0] + (ROAD.windRate[1] - ROAD.windRate[0]) * windPace,
    cutoff: ROAD.cutoff[road.surface],
  };
}

// --- Keeping it alive

/** The small random changes. Kept subtle on purpose: nothing should be heard to wobble. */
export const VARIATION = {
  /** Each tyre recording's rate wanders up to this share either side of where it should be. */
  drift: 0.015,
  /** ...towards a new aim every this many seconds. */
  driftEvery: [0.6, 1.6],
  /** Its level wanders up to this many dB either side. */
  level: 1,
  /** Seconds a recording takes to come in when the surface under it changes, or a skid starts. */
  attack: [0.05, 0.12],
  /** Seconds a recording takes to go when it is no longer wanted. */
  release: 0.18,
  /** The splash going into water: louder the faster, from this share at a crawl to full at `fullAt` m/s, give or take `spread`. */
  splash: { least: 0.25, fullAt: 15, spread: 0.1, rate: [0.95, 1.05] },
} as const;

/** Where a wandering rate and level head next, and in how long. */
export interface Drift {
  /** Share of the rate to add, -VARIATION.drift to +VARIATION.drift. */
  rate: number;
  /** Share of the volume to multiply by, within VARIATION.level dB of 1. */
  gain: number;
  /** Seconds until the next aim. */
  after: number;
}

export function nextDrift(random: Random): Drift {
  return {
    rate: (random() * 2 - 1) * VARIATION.drift,
    gain: 10 ** (((random() * 2 - 1) * VARIATION.level) / 20),
    after: between(VARIATION.driftEvery, random),
  };
}

/** How long a recording takes to come in this time. */
export const attackTime = (random: Random): number => between(VARIATION.attack, random);

/** The splash going into water at `speed`: how loud and how fast it plays. */
export function splashOf(speed: number, random: Random): { gain: number; rate: number } {
  const s = VARIATION.splash;
  const base = s.least + (1 - s.least) * clamp(speed / s.fullAt, 0, 1);
  return { gain: clamp(base * (1 + (random() * 2 - 1) * s.spread), 0, 1), rate: between(s.rate, random) };
}

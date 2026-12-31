/**
 * How finely the stage is drawn: three levels, the one a device starts on, and the automatic resolution
 * that shrinks the picture when frames come late and grows it back when they stop. Pure, and tested in
 * `quality.test.ts`. The world draws at a level (`createWorld` in `world.ts`); the game picks it and runs
 * the automatic resolution (`rally.ts`).
 */

export const QUALITY_LEVELS = ['lite', 'standard', 'high'] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

export interface QualitySpec {
  /** The most pixels drawn for each of the screen's own: the device's pixel ratio, up to this. */
  pixelRatio: number;
  /** Whether edges are smoothed. */
  antialias: boolean;
  /** The share of the stage's trees, rocks and tufts that is grown. */
  bush: number;
  /** The most puffs of dust in the air at once. */
  mostDust: number;
  /** The share of the full rate dust is thrown up at, so a smaller cloud still leaves as long a trail. */
  dustRate: number;
  /** Whether what is brighter than white glows: the lamps at night, the sun low in the sky. */
  bloom: boolean;
  /** Whether the car casts a soft shadow away from the sun, beside the one under it. */
  shadow: boolean;
  /** Whether light hangs in the air: the headlights' beams at night, the sun's shafts at dawn. */
  shafts: boolean;
  /** Whether the water near the car reflects what stands over it. */
  reflection: boolean;
}

/**
 * Standard draws as many pixels as a laptop always has. Lite draws what every phone drew before there were
 * levels: fewer pixels than the screen has, no smoothing, half the bush and less dust; and it leaves out the
 * glow, the car's shadow from the sun, the light in the air and the reflection in the water. High only draws
 * more pixels, on a screen dense enough to have them.
 */
export const QUALITY: Record<QualityLevel, QualitySpec> = {
  lite: { pixelRatio: 0.85, antialias: false, bush: 0.5, mostDust: 160, dustRate: 0.45, bloom: false, shadow: false, shafts: false, reflection: false },
  standard: { pixelRatio: 1.5, antialias: true, bush: 1, mostDust: 420, dustRate: 1, bloom: true, shadow: true, shafts: true, reflection: true },
  high: { pixelRatio: 2, antialias: true, bush: 1, mostDust: 420, dustRate: 1, bloom: true, shadow: true, shafts: true, reflection: true },
};

/** The setting in the drawer: a level, or Auto for the one `levelFor` picks. In the order the button goes round them. */
export const QUALITY_CHOICES = ['auto', 'high', 'standard', 'lite'] as const;
export type QualityChoice = (typeof QUALITY_CHOICES)[number];
export const QUALITY_NAMES: Record<QualityChoice, string> = { auto: 'Auto', high: 'High', standard: 'Standard', lite: 'Lite' };

export const nextQuality = (choice: QualityChoice): QualityChoice => QUALITY_CHOICES[(QUALITY_CHOICES.indexOf(choice) + 1) % QUALITY_CHOICES.length]!;

/** The setting kept on the device. Anything else, or nothing, is Auto. */
export const readQuality = (stored: string | null): QualityChoice => QUALITY_CHOICES.find((choice) => choice === stored) ?? 'auto';

/** What the browser says about the device: its memory in GB (`navigator.deviceMemory`) and its cores (`navigator.hardwareConcurrency`). Either may be missing. */
export interface DeviceHints {
  memory?: number;
  cores?: number;
}

/** The level to draw at. Auto is standard, unless the device says it is a weak one: 4 GB or less, or 4 cores or fewer. */
export function levelFor(choice: QualityChoice, hints: DeviceHints): QualityLevel {
  if (choice !== 'auto') return choice;
  const at = (value: number | undefined, most: number): boolean => value !== undefined && value > 0 && value <= most;
  return at(hints.memory, 4) || at(hints.cores, 4) ? 'lite' : 'standard';
}

/** Pixels drawn for each of the screen's own, at a level, on a device, at a share of the level's full size. */
export const drawnRatio = (level: QualityLevel, devicePixelRatio: number, scale = 1): number => Math.min(devicePixelRatio || 1, QUALITY[level].pixelRatio) * scale;

/**
 * The automatic resolution: down a step soon after frames start coming late, back up a smaller step after a
 * long calm, and slower to try again each time it has had to come down, so it never see-saws.
 */
export const SCALE = {
  /** The smallest share of the level's full size drawn. Standard at this is about lite's size. */
  floor: 0.6,
  /** A frame slower than this missed a 60 Hz screen's refresh. */
  lateMs: 18,
  /** One frame counts for no more than this: a stall or a hidden tab says nothing about the pixels. */
  longestMs: 100,
  /** A step down once the time spent in late frames is this far ahead of the time in frames on time. */
  downAfterMs: 1000,
  down: 0.1,
  /** A step up after this long with no frame late, twice as long after each step down, up to `mostPatienceMs`. */
  upAfterMs: 8000,
  up: 0.05,
  mostPatienceMs: 64000,
} as const;

export interface Scaling {
  /** The share of the level's full size drawn, from `SCALE.floor` to 1. */
  scale: number;
  /** Time in late frames less time in frames on time, in ms: never below 0. */
  late: number;
  /** Time since the last late frame, in ms. */
  calm: number;
  /** How long the calm must last before a step up, in ms. */
  patience: number;
}

export const newScaling = (): Scaling => ({ scale: 1, late: 0, calm: 0, patience: SCALE.upAfterMs });

const hundredths = (n: number): number => Math.round(n * 100) / 100;

/** The automatic resolution after one more frame of `ms` milliseconds. */
export function stepScaling(now: Scaling, ms: number): Scaling {
  const counted = Math.min(Math.max(0, ms), SCALE.longestMs);
  if (ms > SCALE.lateMs) {
    const late = Math.min(SCALE.downAfterMs, now.late + counted);
    if (late < SCALE.downAfterMs || now.scale <= SCALE.floor) return { ...now, late, calm: 0 };
    return { scale: hundredths(Math.max(SCALE.floor, now.scale - SCALE.down)), late: 0, calm: 0, patience: Math.min(SCALE.mostPatienceMs, now.patience * 2) };
  }
  const late = Math.max(0, now.late - counted);
  const calm = now.calm + counted;
  if (calm < now.patience || now.scale >= 1) return { ...now, late, calm };
  return { ...now, scale: hundredths(Math.min(1, now.scale + SCALE.up)), late, calm: 0 };
}

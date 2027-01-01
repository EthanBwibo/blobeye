/**
 * The drivetrain, as numbers, for the X-ray sheet. The drawing in `src/scene/drivetrainScene.ts` is built from this.
 *
 * Units and axes are the car's (see `model.ts`): 100 long, +z is the front, -x is the car's right, y = 0 is the ground.
 *
 * The engine, turbo, differentials and shafts are CC BY models (`public/xray/`, made by `scripts/xray-assets.mjs`),
 * each fitted into the place given here. The engine is at its model's own size; the rest, and every position, are
 * drawn so each part reads from across the car, not measured: see "Illustrative" in `docs/FACTS.md`.
 */
import { WHEELS, type Point } from './model';

/** The car's units in a metre: its wheelbase, 2.525 m, is `WHEELS.frontZ - WHEELS.rearZ` long. */
export const PER_METRE = (WHEELS.frontZ - WHEELS.rearZ) / 2.525;

/** The models the parts are drawn from, as `scripts/xray-assets.mjs` names them. */
export type PartModel = 'engine' | 'turbo' | 'differential' | 'shaft';

/**
 * A model, whole and unstretched, turned by `turn` radians about the upright, then centred in a box and made as large
 * as fits in it. The box is square to the car's axes. The differential's model has its input, where the shaft comes
 * in, towards +x: a quarter turn of -π/2 points that forward, π/2 back.
 */
export interface Fitted {
  model: Exclude<PartModel, 'shaft'>;
  centre: Point;
  size: Point;
  turn?: number;
}

/** A round bar from one point to another: a shaft, drawn from the shaft model stretched to it. It spins with the revs. */
export interface Bar {
  from: Point;
  to: Point;
  radius: number;
}

/** A casing turned round the line from one point to another, `radius` at the front and `endRadius` at the back. Drawn see-through, so what is in it shows. */
export interface Casing {
  from: Point;
  to: Point;
  radius: number;
  endRadius: number;
}

/** The wheel centres' height; the height of the crank, and of the line through the gearbox. */
const AXLE = WHEELS.radius;
const SPINE = 8.4;
/** The engine model's size, 0.867 by 0.563 by 0.553 m, in the car's units. */
const ENGINE_SIZE: Point = [0.8673 * PER_METRE, 0.5625 * PER_METRE, 0.5532 * PER_METRE];
/** The engine's back face, just ahead of the front axle, and its bottom, clear of the ground. */
const ENGINE_BACK = 31.5;
const ENGINE_BOTTOM = 3.3;
const ENGINE_CENTRE: Point = [0, ENGINE_BOTTOM + ENGINE_SIZE[1] / 2, ENGINE_BACK + ENGINE_SIZE[2] / 2];
const GEARBOX_BACK = 11.5;
const CENTRE_DIFF_Z = 14;
/** Where the prop shaft meets the rear differential, in front of it. */
const PINION_Z = WHEELS.rearZ + 5;
/** Half the width of each differential, where its shafts come out. */
const FRONT_HALF = 2.5;
const REAR_HALF = 4;
/** Where a half shaft meets its wheel: inside the tyre's middle. */
const HUB = WHEELS.track - WHEELS.width / 2 + 0.6;

export const ENGINE: Fitted = { model: 'engine', centre: ENGINE_CENTRE, size: ENGINE_SIZE };
/** Behind the right bank, under where the intercooler sits (see docs/FACTS.md). */
export const TURBO: Fitted = { model: 'turbo', centre: [-6.4, 12.4, ENGINE_BACK - 2.2], size: [5.6, 5.6, 5.6] };
export const GEARBOX: Casing = { from: [0, SPINE, ENGINE_BACK], to: [0, SPINE, GEARBOX_BACK], radius: 5.2, endRadius: 2.7 };
/** Its input towards the gearbox, behind it. */
export const FRONT_DIFF: Fitted = { model: 'differential', centre: [0, AXLE, WHEELS.frontZ], size: [FRONT_HALF * 2, 4.4, 6.4], turn: Math.PI / 2 };
/** In line with the gearbox, its shafts running fore and aft. */
export const CENTRE_DIFF: Fitted = { model: 'differential', centre: [0, SPINE, CENTRE_DIFF_Z], size: [3.6, 3.6, 7], turn: Math.PI / 2 };
/** Its input forward, where the prop shaft comes in. */
export const REAR_DIFF: Fitted = { model: 'differential', centre: [0, AXLE, WHEELS.rearZ], size: [REAR_HALF * 2, 7, 11], turn: -Math.PI / 2 };

export const PROP_SHAFT: Bar = { from: [0, SPINE, GEARBOX_BACK], to: [0, AXLE + 0.4, PINION_Z], radius: 0.95 };
/** The four shafts out to the wheels, from each differential's side: front left, front right, rear left, rear right. */
export const HALF_SHAFTS: readonly Bar[] = (
  [
    [WHEELS.frontZ, FRONT_HALF],
    [WHEELS.rearZ, REAR_HALF],
  ] as const
).flatMap(([z, inner]) => ([1, -1] as const).map((side): Bar => ({ from: [side * inner, AXLE, z], to: [side * HUB, AXLE, z], radius: 0.8 })));

/**
 * The drive's share to the front in the 2006 US STI's centre differential, left alone: 41% front, 59% rear
 * (docs/FACTS.md). The torque's flow on the drawing is weighted by it.
 */
export const FRONT_SHARE = 0.41;

/** A stretch of the torque's flow: the way it goes, and its share of the engine's drive. */
export interface Flow {
  path: readonly Point[];
  share: number;
}

/** Just under the line of the gearbox, so the drive going forward to the front differential shows apart from the drive coming back. */
const FORWARD = SPINE - 2.2;
export const FLOWS: readonly Flow[] = [
  { path: [[0, SPINE, ENGINE_BACK + 3], [0, SPINE, CENTRE_DIFF_Z]], share: 1 },
  { path: [[0, SPINE, CENTRE_DIFF_Z], [0, FORWARD, CENTRE_DIFF_Z + 2], [0, FORWARD, WHEELS.frontZ - 3], [0, AXLE, WHEELS.frontZ]], share: FRONT_SHARE },
  { path: [[0, SPINE, CENTRE_DIFF_Z], PROP_SHAFT.from, PROP_SHAFT.to, [0, AXLE, WHEELS.rearZ]], share: 1 - FRONT_SHARE },
  ...([1, -1] as const).flatMap((side): Flow[] => [
    { path: [[0, AXLE, WHEELS.frontZ], [side * HUB, AXLE, WHEELS.frontZ]], share: FRONT_SHARE / 2 },
    { path: [[0, AXLE, WHEELS.rearZ], [side * HUB, AXLE, WHEELS.rearZ]], share: (1 - FRONT_SHARE) / 2 },
  ]),
];

/** A name on the drawing: where on the part its leader line starts, and where the name sits at the other end. */
export interface Tag {
  label: string;
  anchor: Point;
  labelAt: Point;
}

/** Names sit in two rows clear of the car: above the roof and below the ground line. */
const ABOVE = 42;
const BELOW = -8;

/** The six named parts, from nose to tail. */
export const DRIVETRAIN: readonly Tag[] = [
  { label: 'Engine', anchor: [0, ENGINE_CENTRE[1] + ENGINE_SIZE[1] / 2, ENGINE_CENTRE[2] + 2], labelAt: [0, ABOVE, 42] },
  { label: 'Turbo', anchor: [TURBO.centre[0], TURBO.centre[1] + 2.3, TURBO.centre[2]], labelAt: [0, ABOVE, 24] },
  { label: 'Front differential', anchor: [0, AXLE - 2.1, WHEELS.frontZ], labelAt: [0, BELOW, 34] },
  { label: 'Gearbox', anchor: [0, SPINE + 4.2, 22], labelAt: [0, ABOVE, 6] },
  { label: 'Centre differential', anchor: [0, SPINE - 2, CENTRE_DIFF_Z], labelAt: [0, BELOW, 9] },
  { label: 'Rear differential', anchor: [0, AXLE - 2.8, WHEELS.rearZ], labelAt: [0, BELOW, -28] },
];

/** The split, named on the flow itself: the front's share on its way forward, the rear's along the prop shaft. */
export const SPLIT_TAGS: readonly { label: string; at: Point }[] = [
  { label: `${Math.round(FRONT_SHARE * 100)}%`, at: [0, FORWARD - 2.2, 22] },
  { label: `${Math.round((1 - FRONT_SHARE) * 100)}%`, at: [0, 11.6, -4] },
];

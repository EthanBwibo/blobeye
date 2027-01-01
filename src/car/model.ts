/**
 * The car's frame, as numbers: where its wheels, engine and outline are. The model the sheets and the stage draw
 * (`public/car/sti.glb`, see `src/game/carModel.ts`) was scaled and placed to fit it, and the engine and the
 * X-ray's drivetrain are placed in it.
 *
 * Units: the car is 100 long, so every number reads as a percentage of its length.
 * Axes match the engine: +z is the front of the car, -x is the car's right, +y is up, y = 0 is the ground.
 *
 * The outline was traced from two reference drawings of the earlier GD sedan, kept out of the repo in
 * `docs/reference/`: A, the road car's side, front and rear views, and B, the rally car's top view. It is only
 * used to check that the engine and the shafts fit inside the car.
 */

export type Pair = readonly [number, number];
export type Point = readonly [x: number, y: number, z: number];

/** Upper outline from nose to tail, as [z, height]. Traced from A, side view. Scoop, mirror and wing left out. */
export const SIDE_TOP: readonly Pair[] = [
  [49.9, 12.1], [49.7, 13.2], [48.8, 14.4], [48.4, 15.7], [48.2, 16.3], [46.9, 17.1], [45.2, 18.0], // nose and bumper
  [42.9, 18.8], [39.5, 19.7], [36.0, 20.3], [32.6, 20.8], [28.8, 21.3], [25.0, 21.8], [21.1, 22.6], // bonnet
  [16.6, 25.9], [11.9, 29.3], [7.8, 31.7], // windscreen: steeper than the first trace, so the cabin stands up
  [4.8, 32.3], [-1.0, 32.6], [-13.4, 32.6], [-18.0, 32.3], // roof
  [-20.6, 31.4], [-23.8, 29.3], [-27.2, 27.0], [-30.8, 25.1], [-34.2, 24.1], // rear screen: falls away sooner
  [-37.2, 23.8], [-42.1, 23.4], [-46.8, 23.0], // boot
  [-47.2, 20.3], [-47.7, 17.1], [-48.1, 15.1], [-49.1, 14.6], [-50.0, 13.8], // tail and bumper
];

/**
 * Half the body's width along its length, as [z, half-width]. Traced from B, top view, then scaled so the
 * widest point matches drawing A's overall width, because the rally car's arches are wider than the road car's.
 * The two bulges are the wheel arches.
 */
export const PLAN: readonly Pair[] = [
  [50.0, 3.6], [49.6, 8.4], [49.1, 10.4], [48.7, 12.0], [47.8, 14.1], [46.0, 17.0], [44.2, 18.1], [42.4, 18.6], // nose
  [38.8, 19.3], [33.4, 19.7], [22.6, 19.6], [20.8, 19.0], // front arch
  [19.0, 18.4], [-11.6, 18.4], // doors
  [-15.2, 19.0], [-17.0, 19.2], [-20.6, 19.4], [-24.2, 19.7], [-33.1, 19.7], [-36.7, 19.4], // rear arch
  [-38.5, 19.0], [-40.3, 18.6], [-42.1, 18.1], [-43.9, 17.6], [-45.7, 17.0], [-47.5, 15.9], [-49.3, 11.4], [-50.0, 4.3], // tail
];

/** Half-width at the doors, between the arches. From B, top view, scaled as above. */
export const DOOR_HALF_WIDTH = 18.4;

/** The wheels: axle positions, the tyre's radius and width, and the distance from the centre line to the middle of each tyre. */
export const WHEELS = {
  frontZ: 28.8,
  rearZ: -28.2,
  radius: 7.35,
  track: 16.8,
  width: 5.2,
} as const;

/** The bonnet scoop, along the car and across it: the intercooler sits under it. */
export const SCOOP = { front: 34.3, rear: 27.1, halfWidth: 4.5 } as const;

/** Where the centre of the engine sits in the car. */
export const ENGINE_BAY: Point = [0, 10.8, 33];

/** The middle of the car, for the camera to look at and the hero turn to pivot on. */
export const CAR_CENTRE: Point = [0, 15, 0];

/** Read a traced line at any position along the car. `points` run from nose to tail. */
export function lerpAt(points: readonly Pair[], z: number): number {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (z >= first[0]) return first[1];
  if (z <= last[0]) return last[1];
  const i = points.findIndex((p) => p[0] <= z);
  const a = points[i - 1]!;
  const b = points[i]!;
  return a[1] + ((b[1] - a[1]) * (a[0] - z)) / (a[0] - b[0]);
}

/** Half-width of the body shell, without the arch flares, which are separate parts. */
export function bodyHalfWidth(z: number): number {
  return Math.min(lerpAt(PLAN, z), DOOR_HALF_WIDTH);
}

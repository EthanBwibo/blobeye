import type { Heard, RoadState, RoadSurface } from '../engine/model';
import type { Place } from './chase';
import { carSpeeds } from './handling';
import { patchAt, type PatchKind } from './hazards';
import type { Stage, Trial } from './stage';

/** What each patch of road sounds like under the tyres. Murram and the washout are loose stones; the cattle grid is steel bars. */
const PATCH_SOUND: Record<PatchKind, RoadSurface> = { sand: 'soft', mud: 'soft', washout: 'gravel', grid: 'hard', splash: 'water' };
/** Half the distance between the left and right tyres, m. */
const HALF_TRACK = 0.75;

/** Where the camera stands and what it looks at: the sound is heard from there. */
export interface Ear {
  eye: Place;
  target: Place;
}

/**
 * The car on the stage, as the sound of the tyres and the wind hears it, with its tyres placed as heard from
 * `ear`. Off the road is the verge and the bush: soft. The bridge's deck is hard.
 */
export function roadSoundOf(stage: Stage, trial: Trial, ear: Ear): RoadState {
  const { car } = trial;
  const { from, to } = stage.hazards.bridge;
  const patch = patchAt(stage.hazards, trial.progress);
  const surface: RoadSurface = trial.wet
    ? 'water'
    : trial.offset > stage.halfWidth
      ? 'soft'
      : trial.progress >= from && trial.progress <= to
        ? 'hard'
        : patch
          ? PATCH_SOUND[patch.kind]
          : 'gravel';
  // The car's right, flat: heading 0 is along +x, and turning right turns it towards +y.
  const [rx, ry] = [-Math.sin(car.heading), Math.cos(car.heading)];
  const tyre = (side: number): Heard => heardFrom(ear, { x: car.x + rx * HALF_TRACK * side, y: car.y + ry * HALF_TRACK * side, height: trial.height });
  return { speed: Math.hypot(car.vx, car.vy), slide: Math.abs(carSpeeds(car).sideways), surface, grounded: !trial.airborne, left: tyre(-1), right: tyre(1) };
}

/** A place on the stage as heard from `ear`: to the right, up and behind, along the camera's own axes. */
export function heardFrom({ eye, target }: Ear, at: Place): Heard {
  const f = [target.x - eye.x, target.y - eye.y, target.height - eye.height];
  const fl = Math.hypot(f[0]!, f[1]!, f[2]!) || 1;
  const [fx, fy, fz] = [f[0]! / fl, f[1]! / fl, f[2]! / fl];
  // Facing along x, y is to the right (the scene draws x, y and height as its x, z and y), so right is up × forward
  // and up is forward × right.
  const rl = Math.hypot(fx, fy) || 1;
  const [rx, ry] = [-fy / rl, fx / rl];
  const [ux, uy, uz] = [-fz * fx, -fz * fy, fx * fx + fy * fy];
  const ul = Math.hypot(ux, uy, uz) || 1;
  const [dx, dy, dz] = [at.x - eye.x, at.y - eye.y, at.height - eye.height];
  return { x: dx * rx + dy * ry, y: (dx * ux + dy * uy + dz * uz) / ul, z: -(dx * fx + dy * fy + dz * fz) };
}

import type { RoadState, RoadSurface } from '../engine/model';
import { carSpeeds } from './handling';
import { patchAt, type PatchKind } from './hazards';
import type { Stage, Trial } from './stage';

/** What each patch of road sounds like under the tyres. Murram, the washout and the cattle grid are loose stones. */
const PATCH_SOUND: Record<PatchKind, RoadSurface> = { sand: 'soft', mud: 'soft', washout: 'gravel', grid: 'gravel', splash: 'water' };

/** The car on the stage, as the sound of the tyres and the wind hears it. Off the road is the verge and the bush: soft. */
export function roadSoundOf(stage: Stage, trial: Trial): RoadState {
  const { car } = trial;
  const patch = patchAt(stage.hazards, trial.progress);
  const surface: RoadSurface = trial.wet ? 'water' : trial.offset > stage.halfWidth ? 'soft' : patch ? PATCH_SOUND[patch.kind] : 'gravel';
  return { speed: Math.hypot(car.vx, car.vy), slide: Math.abs(carSpeeds(car).sideways), surface, grounded: !trial.airborne };
}

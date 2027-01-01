/**
 * The scripted driver: aims at a point up the road and slows down for what is coming. The medal times
 * were set against it, the tests drive the stages with it, and the benchmark (`?bench`) drives with it.
 * It cannot steer round animals. (Pure.)
 */
import { HANDLING, type DriveInput } from './handling';
import { poseAt, type Stage, type Trial } from './stage';

export function autopilot(stage: Stage, trial: Trial): DriveInput {
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const { car, progress } = trial;
  const speed = Math.hypot(car.vx, car.vy);
  const aim = poseAt(stage, progress + 10 + speed * 0.45);
  const error = turn(Math.atan2(aim.y - car.y, aim.x - car.x) - car.heading);
  const bend = Math.abs(turn(poseAt(stage, progress + 15 + speed * 1.3).heading - poseAt(stage, progress + 5).heading));
  const safe = HANDLING.topSpeed / (1 + bend * 1.5);
  return { throttle: speed < safe ? 1 : 0, brake: speed > safe + 4 ? 1 : 0, steer: Math.max(-1, Math.min(1, error * 3)) };
}

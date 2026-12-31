/**
 * A gamepad, if one is plugged in: the left stick steers, the right trigger is the throttle, the left trigger
 * the brake, and the bottom face button (A, or Cross) the handbrake. Read in the browser's standard layout,
 * which every common pad maps to. Pure apart from `firstPad`, so the mapping is tested without a pad.
 */
import type { DriveInput } from './handling';

/** How far the stick or a trigger must move before it counts: worn sticks rest a little off centre. */
export const DEAD = 0.12;

/** What the parts of a gamepad this reads look like: the browser's `Gamepad`, or a plain stand-in. */
export interface PadLike {
  mapping: string;
  axes: readonly number[];
  buttons: readonly { value: number; pressed: boolean }[];
}

/** Past the dead zone, scaled so the stick still reaches 1 at its edge. */
const beyond = (value: number): number => {
  const size = Math.abs(value);
  return size < DEAD ? 0 : (Math.sign(value) * (Math.min(size, 1) - DEAD)) / (1 - DEAD);
};

/** The pad's controls as the car's, with `steer` the wheel's aim; null if it is not in the standard layout. */
export function readPad(pad: PadLike): Required<DriveInput> | null {
  if (pad.mapping !== 'standard') return null;
  const button = (i: number) => pad.buttons[i]?.value ?? 0;
  return {
    steer: beyond(pad.axes[0] ?? 0),
    throttle: Math.max(0, beyond(button(7))),
    brake: Math.max(0, beyond(button(6))),
    handbrake: pad.buttons[0]?.pressed ? 1 : 0,
  };
}

/** The first pad in the standard layout that is connected, read; null if there is none. */
export function firstPad(): Required<DriveInput> | null {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad?.connected) continue;
    const read = readPad(pad);
    if (read) return read;
  }
  return null;
}

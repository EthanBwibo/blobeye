import { describe, expect, it } from 'vitest';
import { DEAD, readPad, type PadLike } from './gamepad';

const pad = (axes: number[], values: Record<number, number> = {}, mapping = 'standard'): PadLike => ({
  mapping,
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ value: values[i] ?? 0, pressed: (values[i] ?? 0) > 0.5 })),
});

describe('a gamepad', () => {
  it('does nothing at rest, even with a stick resting a little off centre', () => {
    expect(readPad(pad([DEAD * 0.9, 0]))).toEqual({ steer: 0, throttle: 0, brake: 0, handbrake: 0 });
  });
  it('steers with the left stick, all the way at its edge', () => {
    expect(readPad(pad([1, 0]))!.steer).toBe(1);
    expect(readPad(pad([-1, 0]))!.steer).toBe(-1);
    expect(readPad(pad([-0.56, 0]))!.steer).toBeCloseTo(-0.5);
  });
  it('drives with the right trigger, brakes with the left, and the bottom button is the handbrake', () => {
    expect(readPad(pad([0], { 7: 1, 6: 0.56, 0: 1 }))).toEqual({ steer: 0, throttle: 1, brake: expect.closeTo(0.5), handbrake: 1 });
  });
  it('is left alone if the browser cannot say which button is which', () => {
    expect(readPad(pad([1], { 7: 1 }, ''))).toBeNull();
  });
});

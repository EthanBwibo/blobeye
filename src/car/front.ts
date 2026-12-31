/**
 * Which front the car wears: the Blobeye (Japan from November 2002) or the Hawkeye (from June 2005). See
 * `docs/FACTS.md`. Chosen on sheet 1, kept on the device, and followed by every car drawn, the game's included.
 */

export type Front = 'blobeye' | 'hawkeye';

const KEY = 'blobeye.front';

/** A stored or written choice, read safely: anything but the Hawkeye is the Blobeye. */
export const parseFront = (value: string | null | undefined): Front => (value === 'hawkeye' ? 'hawkeye' : 'blobeye');

const read = (): string | null => {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

let chosen: Front = parseFront(read());
const listeners = new Set<(front: Front) => void>();

export const currentFront = (): Front => chosen;

/** Choose a front: kept on the device, and passed to every listener if it changed. */
export function chooseFront(front: Front): void {
  if (front === chosen) return;
  chosen = front;
  try {
    window.localStorage.setItem(KEY, front);
  } catch {
    /* it still stands for this visit */
  }
  for (const listener of listeners) listener(front);
}

/** Hear of each change of front. */
export function onFront(listener: (front: Front) => void): void {
  listeners.add(listener);
}

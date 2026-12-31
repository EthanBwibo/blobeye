import { afterEach, describe, expect, it, vi } from 'vitest';

/** A fresh copy of the module, on a device whose storage holds `stored` (or has no storage at all). */
async function load(stored?: Record<string, string>) {
  vi.resetModules();
  if (stored) {
    const store = new Map(Object.entries(stored));
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
    return { front: await import('./front'), store };
  }
  return { front: await import('./front'), store: undefined };
}

afterEach(() => void vi.unstubAllGlobals());

describe('the choice of front', () => {
  it('is the Blobeye unless the Hawkeye was chosen', async () => {
    const { front } = await load();
    expect(front.currentFront()).toBe('blobeye');
    for (const value of [null, undefined, '', 'bugeye', 'HAWKEYE']) expect(front.parseFront(value)).toBe('blobeye');
    expect(front.parseFront('hawkeye')).toBe('hawkeye');
  });

  it('is kept on the device and read back on the next visit', async () => {
    const first = await load({});
    first.front.chooseFront('hawkeye');
    expect(first.store!.get('blobeye.front')).toBe('hawkeye');
    const next = await load(Object.fromEntries(first.store!));
    expect(next.front.currentFront()).toBe('hawkeye');
  });

  it('tells its listeners of a change, once, and not of the same choice again', async () => {
    const { front } = await load({});
    const heard: string[] = [];
    front.onFront((f) => heard.push(f));
    front.chooseFront('hawkeye');
    front.chooseFront('hawkeye');
    front.chooseFront('blobeye');
    expect(heard).toEqual(['hawkeye', 'blobeye']);
  });

  it('still changes on a device that will not store it', async () => {
    const { front } = await load();
    front.chooseFront('hawkeye');
    expect(front.currentFront()).toBe('hawkeye');
  });
});

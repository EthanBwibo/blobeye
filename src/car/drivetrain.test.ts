import { describe, expect, it } from 'vitest';
import { CENTRE_DIFF, DRIVETRAIN, ENGINE, FLOWS, FRONT_DIFF, FRONT_SHARE, GEARBOX, HALF_SHAFTS, PROP_SHAFT, REAR_DIFF, SPLIT_TAGS, TURBO, type Bar, type Fitted } from './drivetrain';
import { SIDE_TOP, WHEELS, bodyHalfWidth, lerpAt, type Point } from './model';

type Extent = { min: Point; max: Point };

/** The corners of the box a part is fitted into, or of the smallest upright box round a bar. */
function fitted(part: Fitted): Extent {
  const { centre: c, size } = part;
  return { min: [c[0] - size[0]! / 2, c[1] - size[1]! / 2, c[2] - size[2]! / 2], max: [c[0] + size[0]! / 2, c[1] + size[1]! / 2, c[2] + size[2]! / 2] };
}
function bar({ from, to, radius }: Bar): Extent {
  const lo = (k: number) => Math.min(from[k]!, to[k]!) - radius;
  const hi = (k: number) => Math.max(from[k]!, to[k]!) + radius;
  return { min: [lo(0), lo(1), lo(2)], max: [hi(0), hi(1), hi(2)] };
}
const casing: Extent = bar({ ...GEARBOX, radius: GEARBOX.radius });
const same = (a: Point, b: Point) => a.every((v, k) => Math.abs(v - b[k]!) < 1e-9);

describe('drivetrain', () => {
  it('names the six parts and nothing else', () => {
    expect(DRIVETRAIN.map((p) => p.label).sort()).toEqual(['Centre differential', 'Engine', 'Front differential', 'Gearbox', 'Rear differential', 'Turbo']);
  });

  it('runs from nose to tail', () => {
    const along = DRIVETRAIN.map((p) => p.anchor[2]);
    expect(along).toEqual([...along].sort((a, b) => b - a));
  });

  it('puts the front and rear differentials on the axle lines, at wheel-centre height, and the centre one in the gearbox', () => {
    for (const [diff, z] of [[FRONT_DIFF, WHEELS.frontZ], [REAR_DIFF, WHEELS.rearZ]] as const) expect(diff.centre).toEqual([0, WHEELS.radius, z]);
    const centre = fitted(CENTRE_DIFF);
    expect(centre.max[2]).toBeLessThan(casing.max[2]);
    expect(centre.min[2]).toBeGreaterThan(casing.min[2]);
  });

  it('fits inside the body and above the ground', () => {
    const all = [...[ENGINE, TURBO, FRONT_DIFF, CENTRE_DIFF, REAR_DIFF].map(fitted), casing, bar(PROP_SHAFT), ...HALF_SHAFTS.map(bar)];
    for (const { min, max } of all) {
      expect(min[1]).toBeGreaterThan(0);
      for (const z of [min[2], max[2]]) {
        expect(max[1]).toBeLessThan(lerpAt(SIDE_TOP, z));
        expect(Math.max(-min[0], max[0])).toBeLessThan(bodyHalfWidth(z));
      }
    }
  });

  it('joins up: engine, gearbox, prop shaft, rear differential', () => {
    expect(fitted(ENGINE).min[2]).toBeCloseTo(GEARBOX.from[2]);
    expect(PROP_SHAFT.from).toEqual(GEARBOX.to);
    expect(PROP_SHAFT.to[2]).toBeLessThanOrEqual(fitted(REAR_DIFF).max[2]);
    expect(PROP_SHAFT.to[2]).toBeGreaterThan(REAR_DIFF.centre[2]);
  });

  it('takes a shaft from each differential to the inside of each wheel', () => {
    expect(HALF_SHAFTS).toHaveLength(4);
    for (const shaft of HALF_SHAFTS) {
      expect(shaft.from[1]).toBe(WHEELS.radius);
      expect(shaft.to[1]).toBe(WHEELS.radius);
      const diff = shaft.from[2] === WHEELS.frontZ ? FRONT_DIFF : REAR_DIFF;
      expect(Math.abs(shaft.from[0])).toBeCloseTo(diff.size[0] / 2);
      expect(Math.abs(shaft.to[0])).toBeGreaterThan(WHEELS.track - WHEELS.width);
      expect(Math.abs(shaft.to[0])).toBeLessThan(WHEELS.track);
    }
  });

  it('sends the drive 41% to the front and 59% to the rear, and all of it to the four wheels', () => {
    expect(FRONT_SHARE).toBe(0.41);
    // Every stretch but the first starts where others end, and takes what came in, split evenly.
    const [first, ...rest] = FLOWS;
    expect(first!.share).toBe(1);
    const into = (p: Point) => FLOWS.filter((f) => same(f.path[f.path.length - 1]!, p));
    for (const flow of rest) expect(into(flow.path[0]!)).toHaveLength(1);
    const junctions = new Set(rest.map((f) => f.path[0]!.join()));
    for (const at of junctions) {
      const out = FLOWS.filter((f) => f.path[0]!.join() === at).reduce((sum, f) => sum + f.share, 0);
      expect(out).toBeCloseTo(into(at.split(',').map(Number) as unknown as Point)[0]!.share);
    }
    // The ends that go nowhere are the four wheels.
    const ends = FLOWS.map((f) => f.path[f.path.length - 1]!).filter((end) => !FLOWS.some((f) => same(f.path[0]!, end)));
    expect(ends.map((e) => e.join()).sort()).toEqual(HALF_SHAFTS.map((s) => s.to.join()).sort());
    const rear = FLOWS.filter((f) => f.path[f.path.length - 1]![2] === WHEELS.rearZ && f.path.length === 2).reduce((sum, f) => sum + f.share, 0);
    expect(rear).toBeCloseTo(0.59);
    expect(SPLIT_TAGS.map((t) => t.label)).toEqual(['41%', '59%']);
  });

  it('keeps every name clear of the car: above the roof or below the ground', () => {
    const roof = Math.max(...SIDE_TOP.map((p) => p[1]));
    for (const p of DRIVETRAIN) expect(p.labelAt[1] > roof + 5 || p.labelAt[1] < -3).toBe(true);
  });
});

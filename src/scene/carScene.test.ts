import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCar } from './carScene';

// The number plates are drawn on a canvas: here, one with nothing to draw with.
beforeAll(() => void vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
afterAll(() => void vi.unstubAllGlobals());

/** What three would draw of the car: the draws, and the triangles and line segments in each material. */
function drawn(group: THREE.Object3D): { draws: number; each: Map<THREE.Material, number> } {
  const sum = { draws: 0, each: new Map<THREE.Material, number>() };
  const count = (material: THREE.Material, n: number) => sum.each.set(material, (sum.each.get(material) ?? 0) + n);
  group.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return;
    const geometry: THREE.BufferGeometry = object.geometry;
    const corners = geometry.index?.count ?? geometry.getAttribute('position').count;
    if (object instanceof THREE.Mesh) {
      // A mesh of one material is drawn whole, its groups or not; one of several, a group at a time.
      const pieces: [THREE.Material | undefined, number][] = Array.isArray(object.material)
        ? geometry.groups.map(({ count: n, materialIndex = 0 }) => [object.material[materialIndex], Math.min(n, corners)])
        : [[object.material, corners]];
      for (const [material, n] of pieces) {
        if (!material) continue;
        sum.draws += 1;
        count(material, n / 3);
      }
      return;
    }
    sum.draws += 1;
    const material = object.material as THREE.Material;
    if (object instanceof THREE.LineSegments) count(material, corners / 2);
    else count(material, object instanceof THREE.LineLoop ? corners : corners - 1);
  });
  return sum;
}

describe('the car', () => {
  it('is drawn a material at a time while it is solid, with every triangle and line its parts have, in their materials', () => {
    const car = createCar();
    const solid = drawn(car.group);
    car.setOpacity(0.5);
    const fading = drawn(car.group);
    expect(solid.draws).toBeLessThan(80);
    expect(fading.draws).toBeGreaterThan(300);
    // Each material has the same triangles or segments both ways, and no other material comes in.
    const names = (each: Map<THREE.Material, number>) => new Map([...each].map(([material, n]) => [material.name || material.type, n]));
    expect(names(solid.each)).toEqual(names(fading.each));
  });

  it('keeps the texture coordinates its finishes are drawn with, joined or apart', () => {
    /** The materials with a finish, and those of them drawn somewhere without texture coordinates. */
    const finishes = (group: THREE.Object3D) => {
      const seen = { finished: new Set<string>(), bare: new Set<string>() };
      group.traverseVisible((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!material.normalMap) continue;
          seen.finished.add(material.name);
          if (!object.geometry.hasAttribute('uv')) seen.bare.add(material.name);
        }
      });
      return { finished: [...seen.finished].sort(), bare: [...seen.bare] };
    };
    const car = createCar();
    const solid = finishes(car.group);
    expect(solid.finished).toEqual(expect.arrayContaining(['dark', 'gold', 'metal', 'tyre']));
    expect(solid.bare).toEqual([]);
    car.setOpacity(0.5);
    expect(finishes(car.group)).toEqual(solid);
  });

  it('is drawn part by part while it fades, and joined again once it is solid', () => {
    const car = createCar();
    const solid = drawn(car.group).draws;
    car.setOpacity(0.99);
    expect(drawn(car.group).draws).toBeGreaterThan(solid * 4);
    car.setOpacity(1);
    expect(drawn(car.group).draws).toBe(solid);
  });
});

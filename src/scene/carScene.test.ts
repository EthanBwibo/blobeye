import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCar } from './carScene';

// The number plates are drawn on a canvas: here, one with nothing to draw with.
beforeAll(() => void vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
afterAll(() => void vi.unstubAllGlobals());

/** What three would draw of the car: the draws, and the triangles and line segments in them. */
function drawn(group: THREE.Object3D): { draws: number; triangles: number; segments: number } {
  const sum = { draws: 0, triangles: 0, segments: 0 };
  group.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return;
    const geometry: THREE.BufferGeometry = object.geometry;
    const corners = geometry.index?.count ?? geometry.getAttribute('position').count;
    if (object instanceof THREE.Mesh) {
      const pieces: number[] = Array.isArray(object.material) ? geometry.groups.map(({ count }) => Math.min(count, corners)) : [corners];
      sum.draws += pieces.length;
      sum.triangles += pieces.reduce((all, count) => all + count / 3, 0);
      return;
    }
    sum.draws += 1;
    if (object instanceof THREE.LineSegments) sum.segments += corners / 2;
    else sum.segments += object instanceof THREE.LineLoop ? corners : corners - 1;
  });
  return sum;
}

describe('the car', () => {
  it('is drawn a material at a time while it is solid, with every triangle and line its parts have', () => {
    const car = createCar();
    const solid = drawn(car.group);
    car.setOpacity(0.5);
    const fading = drawn(car.group);
    expect(solid.draws).toBeLessThan(80);
    expect(fading.draws).toBeGreaterThan(300);
    expect(solid.triangles).toBe(fading.triangles);
    expect(solid.segments).toBe(fading.segments);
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

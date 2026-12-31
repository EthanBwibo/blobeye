import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENGINE_BAY, PARTS } from '../car/model';
import { CYLINDERS } from '../engine/model';
import { ENGINE_FIRST_SHEET, ENGINE_LAST_SHEET } from './camera';
import { CAR_SCALE, PART_NAMES, PART_TAGS, createEngineParts, tagShown } from './engineParts';

const materials = () => ({
  alloy: new THREE.MeshStandardMaterial(),
  steel: new THREE.MeshStandardMaterial(),
  casting: new THREE.MeshStandardMaterial(),
  pipe: new THREE.MeshStandardMaterial(),
  ghost: new THREE.MeshBasicMaterial(),
  line: new THREE.LineBasicMaterial(),
  soft: new THREE.LineBasicMaterial(),
  hull: new THREE.MeshBasicMaterial(),
});

describe('the engine parts', () => {
  it('name each part on an engine sheet, and nowhere between the sheets', () => {
    for (const name of PART_NAMES) {
      const tag = PART_TAGS[name];
      for (const sheet of tag.sheets) {
        expect(sheet).toBeGreaterThanOrEqual(ENGINE_FIRST_SHEET);
        expect(sheet).toBeLessThanOrEqual(ENGINE_LAST_SHEET);
        expect(tagShown(tag, sheet)).toBe(true);
      }
      expect(tagShown(tag, 0)).toBe(false);
      for (let s = ENGINE_FIRST_SHEET; s < ENGINE_LAST_SHEET; s++) expect(tagShown(tag, s + 0.5)).toBe(false);
    }
  });

  it('put the intercooler under the bonnet scoop, above the engine', () => {
    const { centres } = createEngineParts(materials());
    const { scoop } = PARTS;
    const inEngine = (z: number) => (z - ENGINE_BAY[2]) * CAR_SCALE;
    expect(centres.intercooler.z).toBeGreaterThan(inEngine(scoop.rear));
    expect(centres.intercooler.z).toBeLessThan(inEngine(scoop.front));
    expect(Math.abs(centres.intercooler.x)).toBeLessThan(scoop.halfWidth * CAR_SCALE);
    expect(centres.intercooler.y).toBeGreaterThan(centres.intake.y);
  });

  it('put the turbo behind the cylinders on the right bank, and the belt cover in front of them', () => {
    const { centres } = createEngineParts(materials());
    const zs = CYLINDERS.map((c) => c.z);
    const right = CYLINDERS.find((c) => c.n === 1)!.side;
    expect(centres.turbo.z).toBeLessThan(Math.min(...zs));
    expect(Math.sign(centres.turbo.x)).toBe(right);
    expect(centres.timing.z).toBeGreaterThan(Math.max(...zs));
  });

  it('cost at most 20 draws', () => {
    let draws = 0;
    createEngineParts(materials()).group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) draws++;
    });
    expect(draws).toBeLessThanOrEqual(20);
  });
});

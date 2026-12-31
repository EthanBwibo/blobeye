/**
 * The stage's car as `scripts/car-model.mjs` built it (`public/car/sti.glb`), read the way the stage reads it.
 * It stands in for the drawn car, which the handling, the cameras and the dust were set against, so it has to
 * fit where that one did: its wheels on the same axles, its body about as long, wide and high.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLAN, SIDE_TOP, WHEELS } from '../car/model';
import { createGhost, createStageCar } from './carModel';
import { readCarModel } from './carModel.fixture';

const model = await readCarModel();
const token = (name: string) => new THREE.Color(name === '--body-blue' ? '#0b2e9e' : '#808080');
const box = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);

describe('the car model', () => {
  it("has its wheels where the drawn car's are, on the ground", () => {
    const at = (front: boolean, left: boolean) => model.wheels.find((w) => w.front === front && w.left === left)!.at;
    for (const left of [true, false]) {
      expect(at(true, left).z).toBeCloseTo(WHEELS.frontZ, 1);
      expect(at(false, left).z).toBeCloseTo(WHEELS.rearZ, 1);
    }
    for (const { at, left } of model.wheels) {
      expect(Math.abs(at.x - (left ? 1 : -1) * WHEELS.track)).toBeLessThan(0.3);
      expect(at.y).toBeCloseTo(model.radius, 3);
    }
    // A 225/45 R17 on the drawn car's scale is about 7 units: a little smaller than the drawing's own.
    expect(model.radius).toBeGreaterThan(6.5);
    expect(model.radius).toBeLessThan(WHEELS.radius);
  });

  it('is about as long, wide and high as the drawn car, nose to the front', () => {
    const car = createStageCar(model);
    const paint = box(car.group.getObjectByName('paint')!);
    const roof = Math.max(...SIDE_TOP.map(([, height]) => height));
    const halfWidth = Math.max(...PLAN.map(([, half]) => half));
    expect(paint.max.z - paint.min.z).toBeGreaterThan(97);
    expect(paint.max.z - paint.min.z).toBeLessThan(104);
    // The nose is the longer end: it has the bumper's splitter and the canards.
    expect(paint.max.z).toBeGreaterThan(-paint.min.z);
    expect(paint.max.y).toBeCloseTo(roof, -0.5);
    expect(paint.max.x).toBeCloseTo(halfWidth, -0.5);
    expect(paint.min.x).toBeCloseTo(-halfWidth, -0.5);
    // Nothing of the body below the ground.
    expect(box(car.group.getObjectByName('matte')!).min.y).toBeGreaterThan(0);
  });

  it('is drawn in 21 draws, under 80 thousand triangles', () => {
    const car = createStageCar(model);
    let draws = 0;
    let triangles = 0;
    car.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      draws++;
      triangles += part.geometry.index!.count / 3;
    });
    // Eight looks for the body, three for each of the four wheels, and the shadow under it.
    expect(draws).toBeLessThanOrEqual(21);
    expect(triangles).toBeLessThan(80_000);
  });
});

describe('the stage car', () => {
  /** Where a point on one look of a wheel goes, in the car's frame, for the wheel in the model's list at `index`. */
  const onWheel = (car: ReturnType<typeof createStageCar>, look: string, index: number, point: THREE.Vector3) => {
    const { front, left } = model.wheels[index]!;
    const wheel = car.group.getObjectByName(`wheel ${front ? 'front' : 'rear'}-${left ? 'left' : 'right'}`)!;
    const part = wheel.getObjectByName(look)!;
    car.group.updateMatrixWorld(true);
    return point.clone().applyMatrix4(part.matrixWorld).applyMatrix4(car.group.matrixWorld.clone().invert());
  };
  const top = new THREE.Vector3(0, model.radius, 0);
  /** The front of a tyre, in its own frame: a wheel on the right is the left one turned half round. */
  const frontOf = (left: boolean) => new THREE.Vector3(0, 0, left ? model.radius : -model.radius);

  it('rolls every wheel forward as it goes, a turn for each time round the tyre', () => {
    const car = createStageCar(model);
    car.setRolled((Math.PI / 2) * model.radius);
    model.wheels.forEach(({ at }, i) => {
      // A quarter turn: the top of each tyre has come round to the front.
      const moved = onWheel(car, 'tyre', i, top).sub(at);
      expect(moved.z).toBeCloseTo(model.radius, 4);
      expect(moved.y).toBeCloseTo(0, 4);
    });
  });

  it('steers the front wheels only, to the right for a positive angle', () => {
    const car = createStageCar(model);
    car.setSteer(0.3);
    model.wheels.forEach(({ at, front: isFront, left }, i) => {
      const ahead = onWheel(car, 'tyre', i, frontOf(left)).sub(at);
      // The car's right is -x.
      if (isFront) expect(ahead.x).toBeCloseTo(-model.radius * Math.sin(0.3), 4);
      else expect(ahead.x).toBeCloseTo(0, 4);
    });
  });

  it('has the cap of each wheel facing out', () => {
    const car = createStageCar(model);
    const cap = new THREE.Vector3(WHEELS.width / 2, 0, 0);
    model.wheels.forEach(({ at, left }, i) => {
      expect(Math.sign(onWheel(car, 'gold', i, cap).sub(at).x)).toBe(left ? 1 : -1);
    });
  });

  it('lights its brake lamps brighter than white, and the headlamps only when they are on', () => {
    const car = createStageCar(model);
    car.applyTheme(token);
    const material = (name: string) => (car.group.getObjectByName(name) as THREE.Mesh).material as THREE.MeshStandardMaterial;
    car.setLamps(0, 0);
    expect(material('headlamp').emissiveIntensity).toBe(0);
    expect(material('tail').emissiveIntensity).toBe(0);
    car.setLamps(0, 1);
    expect(material('tail').emissiveIntensity).toBeGreaterThan(1);
    car.setLamps(1, 0);
    expect(material('headlamp').emissiveIntensity).toBeGreaterThan(1);
    expect(material('tail').emissiveIntensity).toBeGreaterThan(0);
  });

  it('casts the sun’s shadow from its outline only, and takes it on everything solid', () => {
    const car = createStageCar(model);
    const casting: string[] = [];
    car.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || part.material === undefined || part.name === '') return;
      if (part.castShadow) casting.push(part.name);
      expect(part.receiveShadow).toBe(!(part.material as THREE.Material).transparent);
    });
    expect(casting.sort()).toEqual(['black', 'matte', 'paint', 'tyre', 'tyre', 'tyre', 'tyre']);
  });

  it('is painted in the site’s blue under a clearcoat', () => {
    const car = createStageCar(model);
    car.applyTheme(token);
    const paint = (car.group.getObjectByName('paint') as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
    expect(paint).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(paint.clearcoat).toBe(1);
    expect(paint.color.getHexString()).toBe('0b2e9e');
  });
});

describe('the ghost', () => {
  it('is the whole car in one shape, drawn into the depth first and then see-through', () => {
    const ghost = createGhost(model, 0.32);
    const [depth, shown] = ghost.group.children as THREE.Mesh[];
    expect(depth!.geometry).toBe(shown!.geometry);
    expect((depth!.material as THREE.Material).colorWrite).toBe(false);
    expect(depth!.renderOrder).toBeLessThan(shown!.renderOrder);
    expect((shown!.material as THREE.Material).opacity).toBe(0.32);
    // The four wheels are in it with the body.
    const size = box(shown!);
    expect(size.min.y).toBeCloseTo(0, 1);
  });
});

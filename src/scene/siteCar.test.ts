import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { readCarModel } from '../game/carModel.fixture';
import { createSiteCar } from './siteCar';

const model = await readCarModel();
const token = (name: string) => new THREE.Color(name === '--ink' ? '#0c3a8a' : '#808080');

/** The car once its model has come. */
async function arrived(): Promise<ReturnType<typeof createSiteCar>> {
  const car = createSiteCar(true, Promise.resolve(model));
  car.applyTheme(token);
  await Promise.resolve();
  await Promise.resolve();
  return car;
}

/** What would be drawn: the solid parts and the X-ray's, by whether their material is the X-ray's shader. */
function drawn(group: THREE.Object3D): { solid: THREE.Mesh[]; xray: THREE.Mesh[] } {
  const seen = { solid: [] as THREE.Mesh[], xray: [] as THREE.Mesh[] };
  group.traverseVisible((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const material = part.material as THREE.Material;
    if (material instanceof THREE.ShaderMaterial) {
      if (material.uniforms.spread) return; // the shadow
      seen.xray.push(part);
    } else seen.solid.push(part);
  });
  return seen;
}

describe('the car on the sheets', () => {
  it('is empty while the model is on its way, and says so', () => {
    const car = createSiteCar(true, new Promise(() => undefined));
    expect(car.state).toBe('loading');
    expect(drawn(car.group).solid).toHaveLength(0);
  });

  it('says so when the model cannot be had', async () => {
    const car = createSiteCar(true, Promise.resolve(null));
    await Promise.resolve();
    await Promise.resolve();
    expect(car.state).toBe('missing');
    expect(drawn(car.group).solid).toHaveLength(0);
  });

  it('is the model, painted and solid, once it has come', async () => {
    const car = await arrived();
    expect(car.state).toBe('ready');
    const { solid, xray } = drawn(car.group);
    expect(solid.length).toBeGreaterThan(10);
    expect(xray).toHaveLength(0);
    const paint = solid.find((part) => part.name === 'paint')!.material as THREE.MeshPhysicalMaterial;
    expect(paint.clearcoat).toBe(1);
    expect(paint.opacity).toBe(1);
  });

  it('turns to an X-ray of its body and wheels, the lamps’ insides, the bare metal and the underside left out, and back', async () => {
    const car = await arrived();
    const parts = drawn(car.group).solid;
    car.setXray(1);
    const { solid, xray } = drawn(car.group);
    expect(solid).toHaveLength(0);
    const left = new Set(['headlamp', 'amber', 'metal', 'matte']);
    expect(xray).toHaveLength(parts.filter((part) => !left.has(part.name)).length);
    // Each wheel's tyre and rim.
    expect(xray.filter((part) => part.parent!.name.startsWith('wheel'))).toHaveLength(8);
    car.setXray(0.5);
    expect(drawn(car.group).solid).toHaveLength(parts.length);
    expect(drawn(car.group).xray).toHaveLength(xray.length);
    car.setXray(0);
    expect(drawn(car.group).xray).toHaveLength(0);
  });

  it('has no orange in its headlamps: their amber is chrome', async () => {
    const car = await arrived();
    const amber = (car.group.getObjectByName('amber') as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(amber.metalness).toBe(1);
    expect(amber.color.getHexString()).toBe('e8ecf0');
  });

  it('lights the car from the studio only while it is solid', async () => {
    const car = await arrived();
    const lit = () => { const on: number[] = []; car.group.traverse((o) => o instanceof THREE.DirectionalLight && on.push(o.intensity)); return on; };
    expect(Math.min(...lit())).toBeGreaterThan(0);
    car.setXray(1);
    expect(Math.max(...lit())).toBe(0);
  });

  it('fades out whole, the X-ray too', async () => {
    const car = await arrived();
    car.setXray(0.5);
    car.setOpacity(0);
    const { solid, xray } = drawn(car.group);
    expect(solid).toHaveLength(0);
    expect(xray).toHaveLength(0);
  });

  it('fades in when it comes, unless motion is reduced', async () => {
    const car = createSiteCar(false, Promise.resolve(model));
    await Promise.resolve();
    await Promise.resolve();
    const paint = () => (car.group.getObjectByName('paint') as THREE.Mesh).material as THREE.Material;
    expect(paint().opacity).toBe(0);
    car.step(0.4);
    expect(paint().opacity).toBeGreaterThan(0);
    expect(paint().opacity).toBeLessThan(1);
    car.step(1);
    expect(paint().opacity).toBe(1);
    expect(paint().transparent).toBe(false);
  });
});

/** The stage's car, read from `public/car/sti.glb` the way the game reads it: for the tests. */
import glb from '../../public/car/sti.glb?inline';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { carModelFrom, type CarModel } from './carModel';

export async function readCarModel(): Promise<CarModel> {
  const bytes = Uint8Array.from(atob(glb.slice(glb.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '');
  return carModelFrom(gltf.scene);
}

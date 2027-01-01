/**
 * The stage's scenery from real, free assets (`public/env/CREDITS.md`): the ground's maps, the thorn tree, the
 * rocks, the shrubs and the grass, and each time of day's sky. `scripts/env-assets.mjs` makes them from the
 * downloads and says what they are in `public/env/env.json`.
 *
 * Loaded once a visit for a quality level, in the background. Never fails: if any of it cannot be had, the
 * stage draws its own simple bush instead (`world.ts`).
 *
 * Part of the game's chunk: nothing here may be imported by the main page.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Light } from './light';
import type { QualityLevel } from './quality';
import type { Species } from './hazards';

const BASE = `${import.meta.env.BASE_URL}env/`;

export const SURFACE_NAMES = ['road', 'laterite', 'grass', 'dirt', 'rock'] as const;
export type SurfaceName = (typeof SURFACE_NAMES)[number];
export const MODEL_NAMES = ['acacia', 'rocks', 'shrubs', 'grass', 'branches'] as const;
export type ModelName = (typeof MODEL_NAMES)[number];
export type AnimalKind = 'zebra' | Species;

/** `env.json`, as `env-assets.mjs` writes it. */
export interface EnvManifest {
  surfaces: Record<SurfaceName, { mean: [number, number, number] }>;
  skies: Record<Light, { sun: [number, number, number]; mean: [number, number, number] }>;
  models: Record<ModelName, { parts: Record<string, { height: number; radius: number }>; means: Record<string, [number, number, number]> }>;
  /** Animals, when their models have been made: each kind's file and its height on the ground, in metres. */
  animals?: Partial<Record<AnimalKind, { file: string; height: number }>>;
}

/** A surface's two maps: the albedo, and the normal's x and y with the roughness. Its mean colour, in linear light. */
export interface SurfaceMaps {
  diff: THREE.Texture;
  nr: THREE.Texture;
  mean: THREE.Color;
}

/** One look of a part: its shape, in the model's frame (standing on the origin, a size of 1), and its material as loaded. */
export interface Piece {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  /** The mean colour of its albedo, in linear light, for tinting it by the stage's colours. */
  mean: THREE.Color;
}

/** A part of a model: its looks, and its size as a share of the size it was stood up at. */
export interface Part {
  pieces: Piece[];
  height: number;
  radius: number;
}

export interface EnvAssets {
  level: QualityLevel;
  surfaces: Record<SurfaceName, SurfaceMaps>;
  models: Record<ModelName, Record<string, Part>>;
  /** Each animal kind that has a model: one to clone for each animal. None yet, and the stage draws its own. */
  animals: Partial<Record<AnimalKind, { scene: THREE.Object3D; height: number; clips: THREE.AnimationClip[] }>>;
  /** Where the sun is in each sky's picture, and the picture itself once asked for (`skyFor`). */
  skies: EnvManifest['skies'];
}

/** The maps' size for a level: the phone's lite level loads half of them, at a quarter of the bytes. */
export const mapSize = (level: QualityLevel): 512 | 1024 => (level === 'lite' ? 512 : 1024);
/** Whether a level lights the stage by the photographed sky and shows it. Lite keeps the drawn one. */
export const photoSky = (level: QualityLevel): boolean => level !== 'lite';

/** The parts of a loaded model, by the names `env-assets.mjs` gave its nodes. */
export function partsFrom(scene: THREE.Object3D, manifest: EnvManifest['models'][ModelName]): Record<string, Part> {
  const parts: Record<string, Part> = {};
  const means = manifest.means;
  for (const [name, size] of Object.entries(manifest.parts)) {
    const node = scene.getObjectByName(name);
    if (!node) throw new Error(`The model has no ${name}`);
    const pieces: Piece[] = [];
    node.updateWorldMatrix(true, true);
    node.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      const mean = means[material.name.replace(/-cut$/, '')] ?? means[material.name] ?? [0.2, 0.2, 0.2];
      // The corners in the part's own frame: the loader keeps them packed small, with a scale on the node.
      const geometry = mesh.geometry.clone();
      for (const [name, packed] of Object.entries(geometry.attributes)) {
        if (packed.array instanceof Float32Array) continue;
        const plain = new Float32Array(packed.count * packed.itemSize);
        for (let i = 0; i < packed.count; i++) for (let c = 0; c < packed.itemSize; c++) plain[i * packed.itemSize + c] = packed.getComponent(i, c);
        geometry.setAttribute(name, new THREE.BufferAttribute(plain, packed.itemSize));
      }
      geometry.applyMatrix4(mesh.matrixWorld);
      geometry.computeBoundingSphere();
      pieces.push({ geometry, material, mean: new THREE.Color(...mean) });
    });
    parts[name] = { pieces, ...size };
  }
  return parts;
}

const loading = new Map<QualityLevel, Promise<EnvAssets | null>>();
const loaded = new Map<QualityLevel, EnvAssets | null>();

async function load(level: QualityLevel): Promise<EnvAssets> {
  const manifest = (await (await fetch(`${BASE}env.json`)).json()) as EnvManifest;
  const textures = new THREE.TextureLoader();
  const size = mapSize(level);
  const map = async (file: string, colour: boolean): Promise<THREE.Texture> => {
    const texture = await textures.loadAsync(`${BASE}ground/${file}`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = level === 'lite' ? 1 : 4;
    return texture;
  };
  const surfaces = Object.fromEntries(
    await Promise.all(
      SURFACE_NAMES.map(async (name) => {
        const [diff, nr] = await Promise.all([map(`${name}-${size}-diff.webp`, true), map(`${name}-${size}-nr.webp`, false)]);
        // The mean is of the albedo in sRGB bytes made linear: the same as three's linear working colours.
        return [name, { diff, nr, mean: new THREE.Color(...manifest.surfaces[name].mean) }] as const;
      }),
    ),
  ) as Record<SurfaceName, SurfaceMaps>;
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const models = Object.fromEntries(
    await Promise.all(MODEL_NAMES.map(async (name) => [name, partsFrom((await gltf.loadAsync(`${BASE}${name}.glb`)).scene, manifest.models[name])] as const)),
  ) as Record<ModelName, Record<string, Part>>;
  const animals: EnvAssets['animals'] = {};
  await Promise.all(
    Object.entries(manifest.animals ?? {}).map(async ([kind, spec]) => {
      try {
        const loaded = await gltf.loadAsync(`${BASE}${spec.file}`);
        animals[kind as AnimalKind] = { scene: loaded.scene, height: spec.height, clips: loaded.animations };
      } catch (err) {
        console.warn(`The ${kind} model could not be loaded; the stage draws its own:`, err);
      }
    }),
  );
  return { level, surfaces, models, animals, skies: manifest.skies };
}

/**
 * Start loading the scenery for a level, or the load already under way. Never fails: null if it could not be
 * had, and the stage draws its own simple bush.
 */
export function loadEnvAssets(level: QualityLevel): Promise<EnvAssets | null> {
  let promise = loading.get(level);
  if (!promise) {
    promise = load(level)
      .catch((err: unknown) => {
        console.warn('The scenery could not be loaded; the stage draws its own bush instead:', err);
        return null;
      })
      .then((assets) => {
        loaded.set(level, assets);
        return assets;
      });
    loading.set(level, promise);
  }
  return promise;
}

/** The scenery for a level if it has come, null if it could not be had, undefined while on its way (or never asked for). */
export const envAssets = (level: QualityLevel): EnvAssets | null | undefined => loaded.get(level);

const skies = new Map<Light, Promise<THREE.DataTexture | null>>();
/** A time of day's sky as a picture, brightness 1 on average above the horizon; null if it could not be had. Loaded once. */
export function skyFor(light: Light): Promise<THREE.DataTexture | null> {
  let sky = skies.get(light);
  if (!sky) {
    sky = new HDRLoader()
      .setDataType(THREE.HalfFloatType)
      .loadAsync(`${BASE}sky/${light}.hdr`)
      .then((texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        texture.wrapS = THREE.RepeatWrapping;
        texture.colorSpace = THREE.LinearSRGBColorSpace;
        texture.needsUpdate = true;
        return texture;
      })
      .catch((err: unknown) => {
        console.warn(`The ${light} sky could not be loaded; the stage draws its own:`, err);
        return null;
      });
    skies.set(light, sky);
  }
  return sky;
}

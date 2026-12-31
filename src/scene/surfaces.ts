import * as THREE from 'three';

/**
 * The fine detail of the car's and the engine's finishes, made in code rather than loaded: for each, a normal
 * map (small bumps) and a roughness map (three reads its green channel, times the material's roughness). Each
 * tiles, so a part's texture coordinates can run on as far as they like.
 */
export type Finish = 'grain' | 'brushed' | 'cast';

const SIZE = 128;

/** A seeded random number from 0 to 1, so the maps are the same on every load. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise that wraps round the square: `across` by `down` cells, read at (x, y) from 0 to 1. */
function noise(across: number, down: number, seed: number): (x: number, y: number) => number {
  const random = seeded(seed);
  const cells = Array.from({ length: across * down }, random);
  const at = (i: number, j: number) => cells[(((j % down) + down) % down) * across + (((i % across) + across) % across)]!;
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [u, v] = [x * across, y * down];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [ease(u - i), ease(v - j)];
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * s;
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * s;
    return top + (bottom - top) * t;
  };
}

/** For each finish: its height field (0 to 1), how strongly that bends the light, and how its roughness varies. */
const RECIPES: Record<Finish, { height: (x: number, y: number) => number; depth: number; rough: (x: number, y: number) => number }> = (() => {
  const fine = noise(64, 64, 1);
  const finer = noise(128, 128, 2);
  const blotch = noise(8, 8, 3);
  const mottle = noise(24, 24, 4);
  // Streaks: barely changing along a line, quickly across it.
  const streak = noise(2, 128, 5);
  const streakFine = noise(4, 128, 6);
  return {
    // Moulded plastic and rubber: an even stipple, a little rougher in its pits.
    grain: { height: (x, y) => 0.65 * fine(x, y) + 0.35 * finer(x, y), depth: 2.2, rough: (x, y) => 0.86 + 0.14 * fine(x, y) },
    // Turned or brushed steel: fine lines one way, and roughness that runs along them.
    brushed: { height: (x, y) => 0.7 * streak(x, y) + 0.3 * streakFine(x, y), depth: 1.6, rough: (x, y) => 0.7 + 0.3 * streak(x, y) },
    // A casting: soft blotches with a sandy grain on them.
    cast: { height: (x, y) => 0.5 * mottle(x, y) + 0.3 * fine(x, y) + 0.2 * blotch(x, y), depth: 2.8, rough: (x, y) => 0.72 + 0.28 * blotch(x, y) },
  };
})();

function texture(data: Uint8Array): THREE.DataTexture {
  const map = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.UVMapping, THREE.RepeatWrapping, THREE.RepeatWrapping, THREE.LinearFilter, THREE.LinearMipmapLinearFilter, 4);
  // Averaged down for distant parts, so the bumps fade out there instead of shimmering.
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function build(finish: Finish): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const { height, depth, rough } = RECIPES[finish];
  const heights = new Float32Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) heights[j * SIZE + i] = height(i / SIZE, j / SIZE);
  const h = (i: number, j: number) => heights[((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)]!;
  const normals = new Uint8Array(SIZE * SIZE * 4);
  const roughness = new Uint8Array(SIZE * SIZE * 4);
  const n = new THREE.Vector3();
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      n.set(-(h(i + 1, j) - h(i - 1, j)) * depth, -(h(i, j + 1) - h(i, j - 1)) * depth, 1).normalize();
      const k = (j * SIZE + i) * 4;
      normals.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], k);
      const r = Math.min(1, rough(i / SIZE, j / SIZE)) * 255;
      roughness.set([r, r, r, 255], k);
    }
  }
  return { normalMap: texture(normals), roughnessMap: texture(roughness) };
}

const built = new Map<Finish, ReturnType<typeof build>>();

/**
 * Give `material` a finish, `repeat` times over each unit of its texture coordinates; `bump` scales how deep it
 * looks. Materials of the same finish share its pictures.
 */
export function finish<M extends THREE.MeshStandardMaterial>(material: M, kind: Finish, repeat: number | [number, number], bump = 1): M {
  const maps = built.get(kind) ?? built.set(kind, build(kind)).get(kind)!;
  const [u, v] = typeof repeat === 'number' ? [repeat, repeat] : repeat;
  for (const key of ['normalMap', 'roughnessMap'] as const) {
    // A copy for the repeat, over the same picture, which is sent to the graphics card once.
    const map = maps[key].clone();
    map.repeat.set(u, v);
    material[key] = map;
  }
  material.normalScale.setScalar(bump);
  return material;
}

/**
 * Texture coordinates for every part drawn in a finish that has none of its own: each corner is projected onto
 * the side of a box it faces most, one unit of texture to `tile` units of the part. Parts whose material keeps
 * its own (`userData.ownUv`, as a lathe's run round it) are left alone. The joined car can only keep what every
 * piece has, so each piece needs them.
 */
export function boxUv(root: THREE.Object3D, tile: number): void {
  const done = new Set<THREE.BufferGeometry>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    const textured = materials.some((m) => (m as THREE.MeshStandardMaterial).normalMap && !m.userData.ownUv);
    const geometry: THREE.BufferGeometry = object.geometry;
    if (!textured || done.has(geometry)) return;
    done.add(geometry);
    const position = geometry.getAttribute('position');
    if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
    const normal = geometry.getAttribute('normal');
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const [ax, ay, az] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
      const [a, b] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y];
      uv[i * 2] = a / tile;
      uv[i * 2 + 1] = b / tile;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}

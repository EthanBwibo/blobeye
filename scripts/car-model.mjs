#!/usr/bin/env node
/**
 * Builds the stage's car, `public/car/sti.glb`, from the model as downloaded from Sketchfab: "Subaru Impreza
 * WRX STi 2004 Custom" by Mac CGI, CC BY 4.0 (`public/car/LICENSE.txt`). The download is not in the repo.
 *
 *   node scripts/car-model.mjs <folder holding scene.gltf, scene.bin and textures/>
 *
 * What it does to the model:
 * - Moves it into the car's own frame and units (`src/car/model.ts`): +z to the front, +x to the car's left,
 *   y up from the ground, 100 long. It is scaled so its axles sit where `WHEELS` puts them, so the handling,
 *   the cameras and the dust that were set against the drawn car still fit; `carModel.test.ts` checks that.
 * - Sorts its 21 materials into the few looks the game draws (`LOOK`), and joins the body into one shape per
 *   look: the game sets each look's paint, glass or chrome itself (`src/game/carModel.ts`). Where one look
 *   joins several colours (red tow hook and black plastic, say), each keeps its colour on its corners.
 * - Keeps one wheel, centred on its own axle, and where all four go. The game draws the four from that one.
 * - Drops the texture coordinates and the one texture, a smooth gradient filed as a normal map, which only
 *   tilted the chrome's light.
 * - Squeezes the result with meshopt, which three.js's loader reads (EXT_meshopt_compression).
 *
 * It prints the sizes it came to, and where the lamps are for `LAMPS` in `src/game/world.ts`.
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/car/sti.glb');
/** Where the axles are, along the car, as `WHEELS.frontZ` and `WHEELS.rearZ` in `src/car/model.ts`. */
const AXLES = { front: 28.8, rear: -28.2 };
/** Metres for each of the car's units on the stage, as `UNIT` in `src/game/world.ts`: for printing the lamps. */
const UNIT = 4.6 / 100;

/** The source's materials, by name, sorted into the looks the game draws. */
const LOOK = {
  Car_Paint: 'paint',
  // Black and polished: trim, mirror caps and the windows, which hide a cabin the model does not have.
  Matte_Shiny: 'black',
  Dark_Chrome: 'black',
  Window: 'black',
  // Rough plastic and rubber underneath and around: black, the red tow hook and the grey horns.
  Matte_Rough: 'matte',
  Bottom: 'matte',
  Grill: 'matte',
  Horns: 'matte',
  Tow_Hook: 'matte',
  // Bare and polished metal: chrome, the exhaust, the bolts and the intercooler's core.
  Chrome: 'metal',
  Chrome_Rough: 'metal',
  Chrome_Textured: 'metal',
  Exhaust: 'metal',
  Cooler: 'metal',
  // Clear lenses over the lamps.
  Clear: 'glass',
  Clear_Side_Signal_Glass: 'glass',
  Turn_Signals: 'amber',
  Reflector: 'amber',
  // The tail lamps' red lens.
  material: 'tail',
  Tire: 'tyre',
  material_20: 'gold',
};
/** The looks that keep the source's colour on each corner, because they join parts of different colours. */
const COLOURED = new Set(['matte', 'metal']);
/** The headlamps' chrome bowls are a look of their own, so they can light up. */
const HEADLAMP = 'Stock HL w/ Reflector';
/** How each look appears in any glTF viewer. The game sets its own (`src/game/carModel.ts`). */
const SHOWN = {
  paint: { color: [0.005, 0.03, 0.34], metal: 0.5, rough: 0.35 },
  black: { color: [0.004, 0.004, 0.005], metal: 0, rough: 0.14 },
  matte: { color: [1, 1, 1], metal: 0, rough: 0.7 },
  metal: { color: [1, 1, 1], metal: 1, rough: 0.2 },
  glass: { color: [0.9, 0.9, 0.9], metal: 0, rough: 0, alpha: 0.25 },
  amber: { color: [0.8, 0.2, 0], metal: 0, rough: 0.2 },
  tail: { color: [0.6, 0.02, 0.01], metal: 0, rough: 0.1, alpha: 0.7 },
  headlamp: { color: [0.9, 0.9, 0.9], metal: 1, rough: 0.1 },
  tyre: { color: [0.012, 0.014, 0.018], metal: 0, rough: 0.9 },
  gold: { color: [0.57, 0.33, 0.03], metal: 1, rough: 0.3 },
};

const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/car-model.mjs <folder holding scene.gltf>');

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const model = await io.read(join(source, 'scene.gltf'));

// --- Column-major 4x4 matrices, as glTF keeps them
const apply = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
/** The inverse transpose of the matrix's turning part, for normals, and whether it mirrors. */
function normalMatrix(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
  // The cofactors, row by row: the inverse transpose times the determinant, so the scale goes when they are normalised.
  const n = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
  const turn = (x, y, z) => {
    const v = [n[0] * x + n[1] * y + n[2] * z, n[3] * x + n[4] * y + n[5] * z, n[6] * x + n[7] * y + n[8] * z];
    // The cofactors are the inverse transpose times the determinant, so a mirroring matrix turns them inside out.
    const length = (Math.hypot(...v) || 1) * Math.sign(det);
    return v.map((value) => value / length);
  };
  return { turn, mirrors: det < 0 };
}

/** Every drawn part of the source: its look, its corners in the source's world, and its triangles. */
const parts = [];
const wheelNodes = [];
for (const scene of model.getRoot().listScenes()) {
  scene.traverse((node) => {
    if (/^Tire(\.\d+)?$/.test(node.getName())) wheelNodes.push(node);
    const mesh = node.getMesh();
    if (!mesh) return;
    const within = (test) => {
      for (let at = node; at; at = at.getParentNode()) if (test(at.getName())) return at;
      return null;
    };
    const wheel = within((name) => /^Tire(\.\d+)?$/.test(name));
    const lamp = within((name) => name === HEADLAMP) !== null;
    const world = node.getWorldMatrix();
    const normals = normalMatrix(world);
    for (const primitive of mesh.listPrimitives()) {
      const material = primitive.getMaterial();
      const name = material.getName();
      let look = LOOK[name];
      if (!look) throw new Error(`No look for the material ${name}`);
      if (lamp && look === 'metal') look = 'headlamp';
      // The dark cap in the middle of each wheel joins the wheel's chrome, black on its corners: one draw fewer.
      if (wheel && look === 'black') look = 'metal';
      const position = primitive.getAttribute('POSITION');
      const normal = primitive.getAttribute('NORMAL');
      if (!(position.getArray() instanceof Float32Array) || !(normal.getArray() instanceof Float32Array)) throw new Error(`${node.getName()} is not stored as plain floats`);
      const count = position.getCount();
      const points = new Float32Array(count * 3);
      const facing = new Float32Array(count * 3);
      const p = [0, 0, 0];
      const n = [0, 0, 0];
      for (let v = 0; v < count; v++) {
        position.getElement(v, p);
        normal.getElement(v, n);
        points.set(apply(world, p[0], p[1], p[2]), v * 3);
        facing.set(normals.turn(n[0], n[1], n[2]), v * 3);
      }
      const indices = primitive.getIndices();
      const triangles = indices ? Uint32Array.from(indices.getArray()) : Uint32Array.from({ length: count }, (_, v) => v);
      if (normals.mirrors) for (let t = 0; t < triangles.length; t += 3) [triangles[t + 1], triangles[t + 2]] = [triangles[t + 2], triangles[t + 1]];
      const [r, g, b] = material.getBaseColorFactor();
      parts.push({ node: node.getName(), look, wheel, points, facing, triangles, colour: [r, g, b] });
    }
  });
}
if (wheelNodes.length !== 4) throw new Error(`Expected four wheels, found ${wheelNodes.length}`);

// --- Into the car's frame. The source's world already has y up and the nose towards +z, so only the scale
// and the place change: the axles to `AXLES`, the middle of the track to x = 0, the bottom of the tyres to y = 0.
const centres = wheelNodes.map((node) => {
  const m = node.getWorldMatrix();
  return { node, at: [m[12], m[13], m[14]] };
});
const frontZ = Math.max(...centres.map((c) => c.at[2]));
const rearZ = Math.min(...centres.map((c) => c.at[2]));
const scale = (AXLES.front - AXLES.rear) / (frontZ - rearZ);
const lowest = Math.min(...parts.filter((part) => part.look === 'tyre').flatMap((part) => Array.from({ length: part.points.length / 3 }, (_, v) => part.points[v * 3 + 1])));
const midX = centres.reduce((sum, c) => sum + c.at[0], 0) / 4;
const offset = [-midX * scale, -lowest * scale, AXLES.front - frontZ * scale];
const toCar = ([x, y, z]) => [x * scale + offset[0], y * scale + offset[1], z * scale + offset[2]];

// The wheel kept: the front one on the car's left (+x), whose cap faces out on that side.
const kept = centres.find((c) => c.at[2] === frontZ && c.at[0] > midX);
const wheels = centres.map(({ node, at }) => {
  const [x, y, z] = toCar(at);
  return { name: `wheel-${z > 0 ? 'front' : 'rear'}-${x > 0 ? 'left' : 'right'}`, at: [x, y, z] };
});

// --- Join the parts of each look: the body's in the car's frame, the kept wheel's round its own axle
function joinLooks(chosen, place) {
  const looks = new Map();
  for (const part of chosen) {
    const look = looks.get(part.look) ?? looks.set(part.look, { points: [], facing: [], colours: [], triangles: [], count: 0 }).get(part.look);
    const count = part.points.length / 3;
    for (let v = 0; v < count; v++) {
      look.points.push(...place([part.points[v * 3], part.points[v * 3 + 1], part.points[v * 3 + 2]]));
      look.facing.push(part.facing[v * 3], part.facing[v * 3 + 1], part.facing[v * 3 + 2]);
      look.colours.push(...part.colour);
    }
    for (const index of part.triangles) look.triangles.push(index + look.count);
    look.count += count;
  }
  return looks;
}
const body = joinLooks(
  parts.filter((part) => !part.wheel),
  toCar,
);
const wheelCentre = kept.at;
const wheel = joinLooks(
  parts.filter((part) => part.wheel === kept.node),
  ([x, y, z]) => [(x - wheelCentre[0]) * scale, (y - wheelCentre[1]) * scale, (z - wheelCentre[2]) * scale],
);

// --- A new document with only that in it
const out = new Document();
out.createBuffer();
const materials = new Map();
const materialFor = (look) => {
  if (materials.has(look)) return materials.get(look);
  const { color, metal, rough, alpha } = SHOWN[look];
  const material = out.createMaterial(look).setBaseColorFactor([...color, alpha ?? 1]).setMetallicFactor(metal).setRoughnessFactor(rough).setDoubleSided(true);
  if (alpha !== undefined) material.setAlphaMode('BLEND');
  materials.set(look, material);
  return material;
};
const accessor = (type, array) => out.createAccessor().setType(type).setArray(array).setBuffer(out.getRoot().listBuffers()[0]);
const meshOf = (name, looks) => {
  const mesh = out.createMesh(name);
  for (const look of Object.keys(SHOWN)) {
    const shape = looks.get(look);
    if (!shape) continue;
    const primitive = out
      .createPrimitive()
      .setMaterial(materialFor(look))
      .setAttribute('POSITION', accessor('VEC3', new Float32Array(shape.points)))
      .setAttribute('NORMAL', accessor('VEC3', new Float32Array(shape.facing)))
      .setIndices(accessor('SCALAR', new Uint32Array(shape.triangles)));
    if (COLOURED.has(look)) primitive.setAttribute('COLOR_0', accessor('VEC3', new Float32Array(shape.colours)));
    mesh.addPrimitive(primitive);
  }
  return mesh;
};
const scene = out.createScene('car');
scene.addChild(out.createNode('body').setMesh(meshOf('body', body)));
scene.addChild(out.createNode('wheel').setMesh(meshOf('wheel', wheel)));
for (const { name, at } of wheels) scene.addChild(out.createNode(name).setTranslation(at));
out.getRoot().setDefaultScene(scene);
out
  .getRoot()
  .getAsset().extras = { title: 'Subaru Impreza WRX STi 2004 Custom', author: 'Mac CGI', source: 'https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-2004-custom-08296bc950364621b6174a3078bb19e0', license: 'CC-BY-4.0', changes: 'Moved, scaled, joined by material, one wheel kept, texture dropped and compressed by scripts/car-model.mjs' };

// The wheels' places are empty nodes, which prune would otherwise take away.
await out.transform(weld(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
mkdirSync(dirname(OUT), { recursive: true });
await io.write(OUT, out);

// --- What it came to
const bounds = (looks) => {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const { points } of looks.values())
    for (let i = 0; i < points.length; i += 3)
      for (let k = 0; k < 3; k++) {
        low[k] = Math.min(low[k], points[i + k]);
        high[k] = Math.max(high[k], points[i + k]);
      }
  return { low, high };
};
const triangles = (looks) => [...looks.entries()].map(([look, shape]) => `${look} ${shape.triangles.length / 3}`).join(', ');
const { low, high } = bounds(body);
const round = (n, places = 2) => Number(n.toFixed(places));
const tyreHigh = bounds(new Map([['tyre', wheel.get('tyre')]])).high;
console.log(`Scale ${round(scale, 4)} car units for each of the source's. Body ${round(high[2] - low[2], 1)} long (${round(low[2], 1)} to ${round(high[2], 1)}), ${round(high[0] - low[0], 1)} wide, ${round(high[1], 1)} high.`);
console.log(`Wheels: ${wheels.map(({ name, at }) => `${name} at [${at.map((n) => round(n)).join(', ')}]`).join('; ')}. Radius ${round(tyreHigh[1])}.`);
console.log(`Body: ${triangles(body)}.`);
console.log(`Wheel: ${triangles(wheel)}; four of them.`);
const total = [...body.values(), ...wheel.values(), ...wheel.values(), ...wheel.values(), ...wheel.values()].reduce((sum, shape) => sum + shape.triangles.length / 3, 0);
console.log(`${total} triangles in all; the body in ${body.size} draws, the wheels in ${wheel.size}.`);
// The lamps, as `LAMPS` in world.ts has them: metres ahead of the middle, to the right, up, and which way each shines.
const lampAt = (look, side) => {
  const sideParts = parts.filter((part) => part.look === look);
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const part of sideParts)
    for (let i = 0; i < part.points.length; i += 3) {
      const at = toCar([part.points[i], part.points[i + 1], part.points[i + 2]]);
      if (Math.sign(at[0]) !== side) continue;
      for (let k = 0; k < 3; k++) {
        low[k] = Math.min(low[k], at[k]);
        high[k] = Math.max(high[k], at[k]);
      }
    }
  // The middle of the lamp across and up, and its face along the car: where it shows from outside.
  const middle = low.map((l, k) => (l + high[k]) / 2);
  const face = look === 'tail' ? low[2] : high[2];
  return [round(face * UNIT), round(-middle[0] * UNIT), round(middle[1] * UNIT)];
};
console.log(`Lamps in metres [ahead, right, up], at their faces: head ${JSON.stringify(lampAt('headlamp', 1))} and ${JSON.stringify(lampAt('headlamp', -1))}, tail ${JSON.stringify(lampAt('tail', 1))} and ${JSON.stringify(lampAt('tail', -1))}.`);
console.log(`Written to ${OUT}`);

#!/usr/bin/env node
/**
 * Builds the X-ray sheet's parts, `public/xray/drivetrain.glb`, from the CC BY models as downloaded (the downloads
 * are not in the repo; each folder holds `model/scene.gltf` and `model/license.txt`, and `public/xray/CREDITS.md`
 * lists them all):
 *
 *   node scripts/xray-assets.mjs <folder holding the downloads' folders, named as in MODELS>
 *
 * Each model is baked flat, centred on the origin and joined into one shape for each look it is drawn in, then
 * welded, simplified to its triangle budget and squeezed with meshopt. The site draws every part in its own
 * metal finishes (`src/scene/drivetrainScene.ts`), so the models' textures, texture coordinates and colours are
 * dropped: nothing to convert to WebP, and nothing of the originals' branding survives in a picture. Sizes are
 * the models' own: the site fits each into the place `src/car/drivetrain.ts` gives it.
 *
 * Re-runnable: it writes the same file from the same downloads.
 */
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/xray');
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/xray-assets.mjs <folder holding the downloads>');
mkdirSync(OUT, { recursive: true });

/**
 * Each part: its download's folder, the looks its materials are drawn in (by the source's material name), its
 * triangle budget for each look, and how far the simplifier may move the surface, as a share of the model's size.
 * Each model already faces the way `src/car/drivetrain.ts` expects: the engine's crank along z with its belts
 * at +z, the front; the shaft's length along z; the differential's input towards +x.
 */
const MODELS = {
  engine: {
    folder: 'subaru_ej257_flat-four_boxer_engine',
    looks: {
      engine_block: 'casting',
      Gray: 'casting',
      chrome: 'steel',
      Bolts: 'steel',
      material_0: 'steel',
      exhaust_pipes: 'steel',
      belts: 'dark',
      collector_paint: 'accent',
      orange: 'accent',
      Yellow: 'accent',
    },
    budget: { casting: 20000, steel: 12000, dark: 7000, accent: 3000 },
    error: 0.05,
  },
  turbo: { folder: 'basic_turbo_charger', looks: { lambert1: 'steel' }, budget: { steel: 5000 } },
  shaft: { folder: 'driveshaft', looks: { material: 'steel' }, budget: { steel: 2500 } },
  differential: { folder: 'jaguar_differential_by_3d_scan_to_cad', looks: { material: 'casting' }, budget: { casting: 9000 } },
};

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

/** A point moved by a column-major 4x4. */
const apply = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);

const triangles = (doc) =>
  doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

// The parts are gathered into one new document.
const target = new Document();
const root = target.getRoot();
const buffer = target.createBuffer();
const scene = target.createScene('xray');
root.setDefaultScene(scene);
/** One plain material for each look: the site swaps in its own. */
const looks = new Map();
const lookMaterial = (name) => looks.get(name) ?? looks.set(name, target.createMaterial(name)).get(name);

for (const [name, spec] of Object.entries(MODELS)) {
  const from = await io.read(join(source, spec.folder, 'model', 'scene.gltf'));
  const before = triangles(from);
  // Every piece's corners where they are in the world, as plain numbers, gathered by look. Positions only:
  // without normals the pieces weld shut, so they simplify far further, and the site works out creased normals for
  // what is left (`toCreasedNormals`).
  const byLook = new Map();
  for (const node of from.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const place = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const look = spec.looks[prim.getMaterial()?.getName() ?? ''];
      if (!look) throw new Error(`${name}: no look for material ${prim.getMaterial()?.getName()}`);
      const gathered = byLook.get(look) ?? byLook.set(look, { points: [], triangles: [] }).get(look);
      const position = prim.getAttribute('POSITION');
      const base = gathered.points.length / 3;
      const v = [0, 0, 0];
      for (let i = 0; i < position.getCount(); i++) for (const c of apply(place, position.getElement(i, v))) gathered.points.push(c);
      const indices = prim.getIndices();
      const count = indices ? indices.getCount() : position.getCount();
      for (let i = 0; i < count; i++) gathered.triangles.push(base + (indices ? indices.getScalar(i) : i));
    }
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { points } of byLook.values()) {
    for (let i = 0; i < points.length; i++) {
      min[i % 3] = Math.min(min[i % 3], points[i]);
      max[i % 3] = Math.max(max[i % 3], points[i]);
    }
  }
  const centre = [0, 1, 2].map((k) => (min[k] + max[k]) / 2);
  const part = target.createNode(name);
  scene.addChild(part);
  let after = 0;
  for (const [look, { points, triangles: corners }] of byLook) {
    const centred = new Float32Array(points.length);
    for (let i = 0; i < points.length; i++) centred[i] = points[i] - centre[i % 3];
    const prim = target
      .createPrimitive()
      .setMaterial(lookMaterial(look))
      .setAttribute('POSITION', target.createAccessor().setType('VEC3').setArray(centred).setBuffer(buffer))
      .setIndices(target.createAccessor().setType('SCALAR').setArray(new Uint32Array(corners)).setBuffer(buffer));
    part.addChild(target.createNode(`${name}-${look}`).setMesh(target.createMesh(`${name}-${look}`).addPrimitive(prim)));
  }
  await target.transform(weld({}));
  for (const node of part.listChildren()) {
    const look = node.getName().slice(name.length + 1);
    const prim = node.getMesh().listPrimitives()[0];
    const count = prim.getIndices().getCount() / 3;
    const ratio = Math.min(1, spec.budget[look] / count);
    if (ratio < 1) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: spec.error ?? 0.02, lockBorder: false });
    const left = prim.getIndices().getCount() / 3;
    after += left;
    console.log(`  ${look}: ${count} to ${left}`);
  }
}

await target.transform(dedup(), prune({ keepLeaves: false }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
const file = join(OUT, 'drivetrain.glb');
await io.write(file, target);
console.log(`wrote ${file}: ${triangles(target)} triangles, ${(statSync(file).size / 1024).toFixed(0)} kB`);

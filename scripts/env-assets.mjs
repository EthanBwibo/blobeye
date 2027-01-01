#!/usr/bin/env node
/**
 * Builds the Safari stage's scenery, `public/env/`, from the free assets as downloaded (the downloads are not
 * in the repo; each folder holds a LICENSE.txt, and `public/env/CREDITS.md` lists them all):
 *
 *   node scripts/env-assets.mjs <folder holding textures/, sky/, rocks/, plants/, sketchfab/ and sketchfab-race/> [only]
 *
 * `only`, a list split by commas, rebuilds just those: `ground`, `sky`, `models`, `animals`, `props`, or single
 * models, animals and props by name (`acacia`, `zebra`, `flag`). What else `env.json` says is kept as it was.
 *
 * What it writes, and what it does to each:
 * - `ground/<surface>-<size>-{diff,nr}.webp`: the ground's maps, tiled by the stage by where each point is.
 *   `diff` is the albedo with the ambient occlusion multiplied in; `nr` is the OpenGL normal's x and y in red
 *   and green and the roughness in blue, so a surface is two samples, not four. 1024 for standard, 512 for lite.
 * - `sky/<light>.hdr`: each time of day's sky, 512 by 256, with the sun's disc clipped out (the stage's own sun
 *   lights it, so the sky must not light it twice) and its brightness scaled so the sky's mean is 1.
 * - `<model>.glb`: each model welded, simplified to its triangle budget, moved to stand on the ground at the
 *   origin at a size of 1 (its radius across, or its height for the tree), its textures at 512 in WebP, and
 *   squeezed with meshopt. See `MODELS` for the budgets.
 * - `env.json`: what the game needs to know about them: each surface's mean colour (the stage tints the maps
 *   by its own colours for the time of day, `world.ts`), each sky's sun, and each model's parts.
 *
 * Re-runnable: it writes the same files from the same downloads.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, dedup, flatten, getBounds, joinPrimitives, mergeDocuments, meshopt, metalRough, prune, resample, simplify, simplifyPrimitive, textureCompress, transformMesh, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/env');
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/env-assets.mjs <folder holding textures/, sky/, rocks/, plants/ and sketchfab/>');
for (const dir of ['', 'ground', 'sky']) mkdirSync(join(OUT, dir), { recursive: true });

/** What is written to `env.json`. */
const only = process.argv[3]?.split(',') ?? null;
/** Whether to build a thing, by its own name or its section's. */
const wanted = (name, section = name) => !only || only.includes(name) || only.includes(section);
const manifest = only ? JSON.parse(readFileSync(join(OUT, 'env.json'), 'utf8')) : { surfaces: {}, skies: {}, models: {} };

// --- The ground

/** The stage's surfaces, and the Poly Haven texture each is made from. */
const SURFACES = {
  road: 'red_dirt_mud_01',
  laterite: 'red_laterite_soil_stones',
  grass: 'withered_grass',
  dirt: 'dry_ground_rocks',
};
const SIZES = [1024, 512];

/** sRGB 0..255 to linear 0..1. */
const linear = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

for (const [surface, asset] of Object.entries(SURFACES)) {
  if (!wanted('ground')) break;
  const dir = join(source, 'textures', asset, '2k');
  const file = (map) => join(dir, `${asset}_${map}_2k.jpg`);
  for (const size of SIZES) {
    const diff = await sharp(file('diff')).resize(size, size).removeAlpha().raw().toBuffer();
    const arm = await sharp(file('arm')).resize(size, size).removeAlpha().raw().toBuffer();
    const nor = await sharp(file('nor_gl')).resize(size, size).removeAlpha().raw().toBuffer();
    const lit = Buffer.alloc(diff.length);
    const nr = Buffer.alloc(diff.length);
    const mean = [0, 0, 0];
    for (let i = 0; i < diff.length; i += 3) {
      // Ambient occlusion from the red channel, softened: the stage's light already shades the ground.
      const ao = 0.35 + 0.65 * (arm[i] / 255);
      for (let c = 0; c < 3; c++) {
        lit[i + c] = Math.round(diff[i + c] * ao);
        mean[c] += linear(lit[i + c]);
      }
      nr[i] = nor[i];
      nr[i + 1] = nor[i + 1];
      nr[i + 2] = arm[i + 1];
    }
    const raw = { raw: { width: size, height: size, channels: 3 } };
    await sharp(lit, raw).webp({ quality: 82 }).toFile(join(OUT, 'ground', `${surface}-${size}-diff.webp`));
    await sharp(nr, raw).webp({ quality: 90 }).toFile(join(OUT, 'ground', `${surface}-${size}-nr.webp`));
    if (size === SIZES[0]) manifest.surfaces[surface] = { source: asset, mean: mean.map((m) => +(m / (size * size)).toFixed(4)) };
  }
  console.log(`ground ${surface} from ${asset}: mean ${manifest.surfaces[surface].mean.join(', ')}`);
}

// --- The skies

const SKIES = {
  dawn: 'qwantani_sunrise_puresky',
  midday: 'qwantani_noon_puresky',
  dusk: 'qwantani_sunset_puresky',
  night: 'qwantani_moonrise_puresky',
};

/** A Radiance .hdr file as floats: flat or run-length encoded scanlines, as Poly Haven writes them. */
function readHdr(path) {
  const bytes = readFileSync(path);
  let at = 0;
  const line = () => {
    let text = '';
    while (bytes[at] !== 0x0a) text += String.fromCharCode(bytes[at++]);
    at++;
    return text;
  };
  if (!line().startsWith('#?')) throw new Error(`${path} is not a Radiance file`);
  while (line() !== '');
  const [, height, , width] = line().split(' ').map((v, i) => (i % 2 ? Number(v) : v));
  const rgbe = new Uint8Array(width * height * 4);
  const row = new Uint8Array(width * 4);
  for (let y = 0; y < height; y++) {
    if (bytes[at] === 2 && bytes[at + 1] === 2 && ((bytes[at + 2] << 8) | bytes[at + 3]) === width) {
      at += 4;
      for (let c = 0; c < 4; c++) {
        for (let x = 0; x < width; ) {
          let count = bytes[at++];
          if (count > 128) {
            count -= 128;
            const value = bytes[at++];
            while (count--) row[(x++) * 4 + c] = value;
          } else while (count--) row[(x++) * 4 + c] = bytes[at++];
        }
      }
    } else {
      row.set(bytes.subarray(at, at + width * 4));
      at += width * 4;
    }
    rgbe.set(row, y * width * 4);
  }
  const rgb = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const e = rgbe[i * 4 + 3];
    const f = e ? 2 ** (e - 136) : 0;
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = rgbe[i * 4 + c] * f;
  }
  return { width, height, rgb };
}

/** Floats to a flat (not run-length encoded) Radiance file, which three's HDRLoader reads. */
function writeHdr(path, { width, height, rgb }) {
  const header = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`, 'latin1');
  const body = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    const most = Math.max(r, g, b);
    if (most < 1e-32) continue;
    const e = Math.ceil(Math.log2(most) + 1e-9);
    const f = 256 / 2 ** e;
    body[i * 4] = Math.min(255, Math.floor(r * f));
    body[i * 4 + 1] = Math.min(255, Math.floor(g * f));
    body[i * 4 + 2] = Math.min(255, Math.floor(b * f));
    body[i * 4 + 3] = e + 128;
  }
  writeFileSync(path, Buffer.concat([header, body]));
}

const luminance = (rgb, i) => 0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2];
/**
 * The way to a pixel of an equirectangular picture, `v` from its top row down, as three.js samples one
 * (`equirectUv`): the angle round from +x towards +z, and the height.
 */
const wayTo = (u, v) => {
  const round = (u - 0.5) * 2 * Math.PI;
  const up = (0.5 - v) * Math.PI;
  return [Math.cos(up) * Math.cos(round), Math.sin(up), Math.cos(up) * Math.sin(round)];
};

for (const [light, asset] of Object.entries(SKIES)) {
  if (!wanted('sky')) break;
  const sky = readHdr(join(source, 'sky', asset, `${asset}_2k.hdr`));
  // The sun (the moon at night): the brightest pixel, and the mean over the sky above the horizon without it.
  let brightest = 0;
  let sunAt = 0;
  for (let i = 0; i < sky.width * sky.height; i++) {
    const l = luminance(sky.rgb, i * 3);
    if (l > brightest) [brightest, sunAt] = [l, i];
  }
  const [su, sv] = [((sunAt % sky.width) + 0.5) / sky.width, (Math.floor(sunAt / sky.width) + 0.5) / sky.height];
  // Down to 512 by 256, averaging each 4 by 4 block, with every value clipped to a few times the upper sky's median.
  const [w, h] = [512, 256];
  const step = sky.width / w;
  const lums = [];
  for (let y = 0; y < sky.height / 2; y += 7) for (let x = 0; x < sky.width; x += 7) lums.push(luminance(sky.rgb, (y * sky.width + x) * 3));
  lums.sort((a, b) => a - b);
  const median = lums[lums.length >> 1];
  const clip = median * 6;
  const small = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      for (let dy = 0; dy < step; dy++) {
        for (let dx = 0; dx < step; dx++) {
          const i = ((y * step + dy) * sky.width + x * step + dx) * 3;
          const l = luminance(sky.rgb, i);
          const k = l > clip ? clip / l : 1;
          for (let c = 0; c < 3; c++) sum[c] += sky.rgb[i + c] * k;
        }
      }
      for (let c = 0; c < 3; c++) small[(y * w + x) * 3 + c] = sum[c] / (step * step);
    }
  }
  // Scaled so the mean over the upper half is 1, and the mean colour there kept for the stage.
  const mean = [0, 0, 0];
  for (let i = 0; i < (w * h) / 2; i++) for (let c = 0; c < 3; c++) mean[c] += small[i * 3 + c];
  const scale = 1 / (luminance(mean, 0) / ((w * h) / 2));
  for (let i = 0; i < small.length; i++) small[i] *= scale;
  writeHdr(join(OUT, 'sky', `${light}.hdr`), { width: w, height: h, rgb: small });
  const sun = wayTo(su, sv).map((v) => +v.toFixed(3));
  manifest.skies[light] = { source: asset, sun, mean: mean.map((m) => +((m * scale) / ((w * h) / 2)).toFixed(3)) };
  console.log(`sky ${light} from ${asset}: sun at ${sun.join(', ')} (${((Math.asin(sun[1]) * 180) / Math.PI).toFixed(1)} degrees up)`);
}

// --- The models

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

/**
 * Each model: where it comes from, the nodes kept (each becomes a part of its own, moved to the origin), how
 * each part is sized (`radius` across, or `height`), how far it is sunk into the ground as a share of its height,
 * the share of its triangles kept, and the textures given an alpha channel from a mask.
 */
const MODELS = {
  acacia: { file: 'sketchfab/acacia-umbrella/model/scene.gltf', size: 'height', sink: 0.01, keep: 0.28, wholeBark: true, parts: 'all' },
  // Two more kinds of thorn tree, mixed in among the umbrella thorns: a whistling thorn, and a taller acacia of leafy cards.
  thorn: { file: 'sketchfab/whistling_thorn_savannah_acacia/model/scene.gltf', size: 'height', sink: 0.01, keep: 0.42, wholeBark: true, parts: 'all' },
  acaciaTall: { file: 'sketchfab/acacia_tree/model/scene.gltf', size: 'height', sink: 0.01, keep: 1, parts: 'all', cut: true },
  rocks: {
    file: [
      ['rock_07', 'rocks/rock_07/rock_07_1k.gltf', 0.03],
      ['rock_09', 'rocks/rock_09/rock_09_1k.gltf', 0.035],
      ['boulder_03', 'rocks/namaqualand_boulder_03/namaqualand_boulder_03_1k.gltf', 0.012],
      ['boulder_04', 'rocks/namaqualand_boulder_04/namaqualand_boulder_04_1k.gltf', 0.013],
    ],
    size: 'radius',
    sink: 0.12,
  },
  shrubs: { file: 'plants/wild_rooibos_bush/wild_rooibos_bush_1k.gltf', size: 'height', sink: 0.02, keep: 0.08, error: 0.06, parts: ['wild_rooibos_bush_a', 'wild_rooibos_bush_b', 'wild_rooibos_bush_c'], alpha: 'plants/wild_rooibos_bush/textures/wild_rooibos_bush_alpha_1k.png', oneLook: true },
  grass: { file: 'plants/grass_bermuda_01/grass_bermuda_01_1k.gltf', size: 'height', sink: 0, keep: 1, parts: 'all', alpha: 'plants/grass_bermuda_01/textures/grass_bermuda_01_alpha_1k.png', join: true, grey: true },
  branches: { file: 'plants/dry_branches_medium_01/dry_branches_medium_01_1k.gltf', size: 'radius', sink: 0.1, keep: 0.06, error: 0.08, parts: 'all', oneShape: true },
};

const triangles = (doc) => doc.getRoot().listMeshes().reduce((sum, mesh) => sum + mesh.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);

/** Bake every node's place into its mesh, so each part's corners are in the model's world. */
async function bake(doc) {
  // Every mesh's node made a child of the scene, its parents' places folded into its own.
  await doc.transform(flatten());
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const world = node.getWorldMatrix();
    transformMesh(node.getMesh(), world);
    clearNodeTransform(node);
    node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
}

/** Move a node's mesh to stand on the origin at a size of 1, and say what it was. */
function standUp(node, size, sink) {
  const { min, max } = getBounds(node);
  const height = max[1] - min[1];
  const radius = Math.max(max[0] - min[0], max[2] - min[2]) / 2;
  const s = 1 / (size === 'height' ? height : radius);
  const [cx, cz] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
  const matrix = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, -cx * s, (-min[1] - sink * height) * s, -cz * s, 1];
  transformMesh(node.getMesh(), matrix);
  return { height: +(height * s).toFixed(3), radius: +(radius * s).toFixed(3) };
}

/** Drop what the game does not read: extra texture coordinates, tangents, vertex colours, material extensions. */
function strip(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const name of prim.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(name)) prim.setAttribute(name, null);
    }
  }
  for (const material of doc.getRoot().listMaterials()) {
    for (const ext of material.listExtensions()) material.setExtension(ext.extensionName, null);
    // The texture transforms, baked into the coordinates: the game reads plain ones.
    const info = material.getBaseColorTextureInfo();
    const transform = info?.getExtension('KHR_texture_transform');
    if (transform) {
      const [sx, sy] = transform.getScale();
      const [ox, oy] = transform.getOffset();
      const done = new Set();
      for (const mesh of doc.getRoot().listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          if (prim.getMaterial() !== material) continue;
          const uv = prim.getAttribute('TEXCOORD_0');
          if (!uv || done.has(uv)) continue;
          done.add(uv);
          const v = [0, 0];
          for (let i = 0; i < uv.getCount(); i++) {
            uv.getElement(i, v);
            uv.setElement(i, [v[0] * sx + ox, v[1] * sy + oy]);
          }
        }
      }
      for (const slot of [info, material.getNormalTextureInfo(), material.getMetallicRoughnessTextureInfo()]) slot?.setExtension('KHR_texture_transform', null);
    }
  }
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName.startsWith('KHR_materials') || ext.extensionName === 'KHR_texture_transform') ext.dispose();
}

/** Give every texture the mask's alpha, and the materials that use them a cut-out edge. */
/**
 * The colour of the cut-out's edge spread out into the see-through pixels round it, and its mean into the rest:
 * the photo's dark background, blended in at the edge and in the smaller mips, would ring each leaf and blade.
 */
function bleed(rgba, size) {
  const n = size * size;
  const known = new Uint8Array(n);
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (rgba[i * 4 + 3] < 160) continue;
    known[i] = 1;
    for (let c = 0; c < 3; c++) sum[c] += rgba[i * 4 + c];
    count++;
  }
  for (let pass = 0; pass < 24; pass++) {
    const next = known.slice();
    for (let i = 0; i < n; i++) {
      if (known[i]) continue;
      const x = i % size;
      const around = [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size].filter((j) => j >= 0 && j < n && known[j]);
      if (!around.length) continue;
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(around.reduce((t, j) => t + rgba[j * 4 + c], 0) / around.length);
      next[i] = 1;
    }
    known.set(next);
  }
  for (let i = 0; i < n; i++) if (!known[i]) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(sum[c] / Math.max(1, count));
}

async function withAlpha(doc, maskFile, grey = false) {
  // The masks are 16-bit grey: read as one byte a pixel.
  const mask = await sharp(join(source, maskFile)).toColourspace('b-w').resize(1024, 1024).extractChannel(0).raw({ depth: 'uchar' }).toBuffer();
  if (mask.length !== 1024 * 1024) throw new Error(`${maskFile} did not read as one byte a pixel`);
  for (const material of doc.getRoot().listMaterials()) {
    if (material.getAlphaMode() === 'OPAQUE' && !/grass/i.test(material.getName())) continue;
    const texture = material.getBaseColorTexture();
    if (!texture) continue;
    // Grey, for a green grass the stage tints to the dry season's straw: its light and shade kept, not its green.
    const { data: rgb, info } = await (grey ? sharp(Buffer.from(texture.getImage())).greyscale() : sharp(Buffer.from(texture.getImage()))).resize(1024, 1024).removeAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true });
    const rgba = Buffer.alloc(1024 * 1024 * 4);
    for (let i = 0; i < 1024 * 1024; i++) {
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = rgb[i * info.channels + (info.channels === 1 ? 0 : c)];
      rgba[i * 4 + 3] = mask[i];
    }
    bleed(rgba, 1024);
    const png = await sharp(rgba, { raw: { width: 1024, height: 1024, channels: 4 } }).png().toBuffer();
    const cut = doc.createTexture(`${texture.getName()}-cut`).setImage(new Uint8Array(png)).setMimeType('image/png');
    material.setBaseColorTexture(cut).setAlphaMode('MASK').setAlphaCutoff(0.5);
  }
}

/** The mean colour of each material's albedo, in linear light, for tinting by the stage's colours. */
async function means(doc) {
  const out = {};
  for (const material of doc.getRoot().listMaterials()) {
    const texture = material.getBaseColorTexture();
    if (!texture) continue;
    // At full size: smaller, a cut-out's thin blades would be mostly edge, and its mean too dark.
    const { data, info } = await sharp(Buffer.from(texture.getImage())).ensureAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true });
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < info.width * info.height; i++) {
      if (data[i * 4 + 3] < 128) continue;
      for (let c = 0; c < 3; c++) sum[c] += linear(data[i * 4 + c]);
      n++;
    }
    out[material.getName()] = sum.map((s) => +(s / Math.max(1, n)).toFixed(4));
  }
  return out;
}

for (const [name, spec] of Object.entries(MODELS)) {
  if (!wanted(name, 'models')) continue;
  const files = Array.isArray(spec.file) ? spec.file : [[name, spec.file, spec.keep]];
  const doc = await io.read(join(source, files[0][1]));
  // Several files become one: the rest are merged in, each its own part.
  const partKeep = new Map();
  for (const [i, [part, file, keep]] of files.entries()) {
    const from = i === 0 ? doc : await io.read(join(source, file));
    await bake(from);
    const nodes = from.getRoot().listNodes().filter((n) => n.getMesh());
    if (Array.isArray(spec.file)) {
      for (const n of nodes) n.setName(part);
      partKeep.set(part, keep);
    }
    if (i > 0) {
      const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
      const map = mergeDocuments(doc, from);
      for (const n of nodes) scene.addChild(map.get(n));
    }
  }
  // One buffer, as a .glb must have.
  const [buffer, ...others] = doc.getRoot().listBuffers();
  for (const accessor of doc.getRoot().listAccessors()) accessor.setBuffer(buffer);
  for (const other of others) other.dispose();
  strip(doc);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  let nodes = doc.getRoot().listNodes().filter((n) => n.getMesh());
  if (Array.isArray(spec.parts)) {
    for (const n of nodes) if (!spec.parts.includes(n.getName())) n.dispose();
    nodes = nodes.filter((n) => spec.parts.includes(n.getName()));
  }
  // A model of one piece in many meshes (the tree: its bark and two foliages) is one part; sized as a whole.
  const whole = spec.parts === 'all' && !spec.join;
  const parts = {};
  if (whole) {
    const { min, max } = getBounds(scene);
    const height = max[1] - min[1];
    const radius = Math.max(max[0] - min[0], max[2] - min[2]) / 2;
    const s = 1 / (spec.size === 'height' ? height : radius);
    const [cx, cz] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
    const matrix = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, -cx * s, (-min[1] - spec.sink * height) * s, -cz * s, 1];
    for (const mesh of doc.getRoot().listMeshes()) transformMesh(mesh, matrix);
    parts[name] = { height: +(height * s).toFixed(3), radius: +(radius * s).toFixed(3) };
    const holder = doc.createNode(name);
    for (const n of nodes) holder.addChild(n);
    scene.addChild(holder);
  } else if (spec.join) {
    // Grass: made into a clump of cards below.
    for (const n of nodes) scene.addChild(n);
  } else {
    for (const n of nodes) {
      parts[n.getName()] = standUp(n, spec.size, spec.sink);
      scene.addChild(n);
    }
  }
  if (spec.join) {
    // A clump of cards, each showing one of the whole tufts from the grass's own picture (where they are on it, as
    // shares of its width and height, from the top: found from its alpha mask), crossed round the middle so it
    // looks full from every side. Ten triangles, where the model's own blade pieces were many times that.
    const TUFTS = [
      [0.527, 0.352, 0.727, 0.559],
      [0.27, 0.395, 0.469, 0.551],
      [0.039, 0.41, 0.195, 0.555],
      [0.77, 0.313, 0.949, 0.559],
      [0.031, 0.148, 0.32, 0.301],
    ];
    const material = nodes[0].getMesh().listPrimitives()[0].getMaterial();
    const position = [];
    const normal = [];
    const uv = [];
    const index = [];
    TUFTS.forEach(([u0, v0, u1, v1], i) => {
      const angle = (i / TUFTS.length) * Math.PI;
      const wide = ((u1 - u0) / (v1 - v0)) * 0.5;
      const [c, sn] = [Math.cos(angle), Math.sin(angle)];
      const shift = [(i % 2 ? 0.08 : -0.06) * sn, (i % 2 ? -0.05 : 0.07) * c];
      const base = position.length / 3;
      for (const [x, y, u, v] of [[-wide, 0, u0, v1], [wide, 0, u1, v1], [wide, 1, u1, v0], [-wide, 1, u0, v0]]) {
        position.push(x * c + shift[0], y * (0.8 + (i % 3) * 0.1), x * sn + shift[1]);
        normal.push(0, 1, 0);
        uv.push(u, v);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const buffer = doc.getRoot().listBuffers()[0];
    const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const card = doc.createPrimitive().setMaterial(material)
      .setAttribute('POSITION', accessor('VEC3', new Float32Array(position)))
      .setAttribute('NORMAL', accessor('VEC3', new Float32Array(normal)))
      .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(uv)))
      .setIndices(accessor('SCALAR', new Uint16Array(index)));
    for (const n of nodes) n.dispose();
    scene.addChild(doc.createNode('grass').setMesh(doc.createMesh('grass').addPrimitive(card)));
    parts.grass = { height: 1, radius: 0.35 };
  }
  if (spec.alpha) await withAlpha(doc, spec.alpha, spec.grey);
  // Their own cut-outs, drawn with an edge and no blending.
  if (spec.cut) for (const material of doc.getRoot().listMaterials()) if (material.getAlphaMode() !== 'OPAQUE') material.setAlphaMode('MASK').setAlphaCutoff(0.5);
  if (spec.oneShape) {
    // Pieces of one look, as one shape: one draw.
    const meshes = doc.getRoot().listMeshes();
    const prims = meshes.flatMap((mesh) => mesh.listPrimitives());
    const joined = joinPrimitives(prims);
    const [first, ...rest] = meshes;
    for (const prim of first.listPrimitives()) first.removePrimitive(prim);
    first.addPrimitive(joined);
    for (const node of doc.getRoot().listNodes()) if (rest.includes(node.getMesh())) node.dispose();
  }
  if (spec.oneLook) {
    // The shrub's twigs, leaves and bark are all on one picture, the bark where the mask is solid: one look, one shape a shrub.
    const look = doc.getRoot().listMaterials().find((m) => m.getAlphaMode() === 'MASK');
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const prims = mesh.listPrimitives();
      for (const prim of prims) prim.setMaterial(look);
      const joined = joinPrimitives(prims);
      for (const prim of prims) mesh.removePrimitive(prim);
      mesh.addPrimitive(joined);
    }
  }
  const before = triangles(doc);
  await doc.transform(dedup(), prune(), weld({}));
  if (Array.isArray(spec.file)) {
    for (const node of doc.getRoot().listNodes()) {
      const keep = partKeep.get(node.getName());
      if (!node.getMesh() || keep === undefined) continue;
      for (const prim of node.getMesh().listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: keep, error: 0.05 });
    }
  } else if (spec.keep < 1) {
    // With wholeBark only the leaves are thinned: simplified, a forked trunk collapses into one smooth cone.
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        if (spec.wholeBark && /bark/i.test(prim.getMaterial()?.getName() ?? '')) continue;
        simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: spec.keep, error: spec.error ?? 0.02 });
      }
    }
  }
  const tinted = await means(doc);
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const after = triangles(doc);
  await io.write(join(OUT, `${name}.glb`), doc);
  manifest.models[name] = { parts, means: tinted, triangles: after };
  console.log(`model ${name}: ${before} triangles to ${after}, parts ${Object.keys(parts).join(', ')}`);
}

// --- The animals and the race furniture

/**
 * Each animal the stage shows (`FAUNA` in `envAssets.ts`): its download, the share of its triangles kept, how far
 * to turn it about the upright so it faces +x as the game's animals do (degrees), and the movements kept by name
 * (all, when left out). Nothing is sized here: the game stands each on the ground at its own height, measured
 * in the pose it is drawn in, as a skinned model's corners are not where its file says until its bones move them.
 * Still models are welded into one piece for each look, so each is a draw or two; rigged ones keep their bones.
 */
const ANIMALS = {
  zebra: { folder: 'sketchfab/zebra', keep: 0.4, turn: 90 },
  giraffe: { folder: 'sketchfab/reticulated_giraffe_-_rigged__animated', keep: 0.1, turn: 90, clips: ['02_Walk', '01_Idle_Ruminating'], drop: /Tongue|Eye/ },
  ostrich: { folder: 'sketchfab/ostrich_walk_animation', keep: 0.12, turn: 90 },
  gazelle: { folder: 'sketchfab/gazella', keep: 0.6, turn: 90 },
  wildebeest: { folder: 'sketchfab/wildebeest', keep: 0.25, turn: 72 },
  zebu: { folder: 'sketchfab/zebu_cattle_bull_animal_3d_model_free', keep: 0.18, turn: 180 },
};

/**
 * The race furniture (`PROPS` in `envAssets.ts`), each a file of its own: its download, the nodes kept (by name, all
 * when left out), the share of triangles kept, and, like the animals, a turn. Sized by the game.
 */
const PROPS = {
  truss: { file: 'sketchfab-race/finish_line/model/scene.gltf', keep: 0.06, error: 0.2, turn: 0 },
  barrier: { file: 'sketchfab-race/metal_barrier__game_ready__4k/model/scene.gltf', keep: 0.3, error: 0.05, turn: 0 },
  cone: { file: 'sketchfab-race/traffic_cones/model/scene.gltf', keep: 1, turn: 0, nodes: /^Traffic_Cone_1_1/ },
};

/** What a rigged model's shape needs besides what `strip` keeps: its bones' names and weights. */
const SKINNED = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'];

/** One look, one shape: a still model's pieces that share a material joined, so it draws once for each look. */
function joinByLook(doc) {
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const byLook = new Map();
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const list = byLook.get(prim.getMaterial()) ?? [];
    list.push(prim);
    byLook.set(prim.getMaterial(), list);
  }
  const holder = doc.createNode('model');
  for (const [material, prims] of byLook) {
    const joined = joinPrimitives(prims);
    holder.addChild(doc.createNode(material?.getName() ?? 'piece').setMesh(doc.createMesh(material?.getName() ?? 'piece').addPrimitive(joined)));
  }
  for (const node of doc.getRoot().listNodes()) if (node !== holder && !holder.listChildren().includes(node)) node.dispose();
  for (const mesh of doc.getRoot().listMeshes()) if (!mesh.listParents().some((p) => p.propertyType === 'Node')) mesh.dispose();
  scene.addChild(holder);
}

/** A download made small for the stage: see `ANIMALS` and `PROPS`. */
async function shipModel(name, file, spec) {
  const doc = await io.read(join(source, file));
  await doc.transform(metalRough());
  const skinned = doc.getRoot().listSkins().length > 0;
  const morphs = doc.getRoot().listMeshes().some((m) => m.listPrimitives().some((p) => p.listTargets().length));
  // Keep only the movements named, and drop the pieces named (a tongue inside the mouth, eyes a few pixels across).
  if (spec.clips) for (const clip of doc.getRoot().listAnimations()) if (!spec.clips.includes(clip.getName())) clip.dispose();
  const drop = (node) => (spec.drop && spec.drop.test(node.getMesh()?.listPrimitives()[0]?.getMaterial()?.getName() ?? '')) || (spec.nodes && node.getMesh() && !spec.nodes.test(node.getName()));
  for (const node of doc.getRoot().listNodes()) if (node.getMesh() && drop(node)) node.setMesh(null);
  await doc.transform(prune());
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const semantic of prim.listSemantics()) if (!SKINNED.includes(semantic)) prim.setAttribute(semantic, null);
    }
  }
  for (const material of doc.getRoot().listMaterials()) {
    for (const ext of material.listExtensions()) material.setExtension(ext.extensionName, null);
    // Cut-outs, not blends: blended pieces are sorted, and sorted wrong against the stage's see-through dust.
    if (material.getAlphaMode() === 'BLEND') material.setAlphaMode('MASK').setAlphaCutoff(0.5);
    // The game draws them matt (no roughness or metal maps), and lit by the stage, not glowing.
    material.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]).setOcclusionTexture(null).setMetallicRoughnessTexture(null);
  }
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName.startsWith('KHR_materials') || ext.extensionName === 'KHR_texture_transform') ext.dispose();
  if (!skinned && !morphs) {
    await bake(doc);
    joinByLook(doc);
  }
  const before = triangles(doc);
  await doc.transform(prune(), dedup());
  if (spec.keep < 1) {
    // Welded first, or the simplifier cannot move across the seams of the texture's pieces at all.
    await doc.transform(weld({}), simplify({ simplifier: MeshoptSimplifier, ratio: spec.keep, error: spec.error ?? 0.02 }));
  }
  // Turned to face +x, under one root the game finds by name.
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const turn = (spec.turn * Math.PI) / 180;
  const root = doc.createNode(name).setRotation([0, Math.sin(turn / 2), 0, Math.cos(turn / 2)]);
  for (const child of scene.listChildren()) root.addChild(child);
  scene.addChild(root);
  await doc.transform(
    // Keyframes that a straight line through their neighbours would give anyway, dropped.
    resample({ tolerance: 1e-3 }),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(join(OUT, `${name}.glb`), doc);
  const clips = doc.getRoot().listAnimations().map((a) => a.getName());
  console.log(`${name}: ${before} triangles to ${triangles(doc)}, ${skinned ? 'rigged' : morphs ? 'morphing' : 'still'}, movements ${clips.join(', ') || 'none'}`);
  return { file: `${name}.glb`, clips };
}

for (const [kind, spec] of Object.entries(ANIMALS)) {
  if (!wanted(kind, 'animals')) continue;
  const file = join(spec.folder, 'model', 'scene.gltf');
  if (!existsSync(join(source, file))) {
    console.log(`animal ${kind}: no download at ${spec.folder}, the stage draws its own`);
    continue;
  }
  manifest.animals ??= {};
  manifest.animals[kind] = await shipModel(`animal-${kind}`, file, spec);
}
for (const [name, spec] of Object.entries(PROPS)) {
  if (!wanted(name, 'props')) continue;
  manifest.props ??= {};
  manifest.props[name] = await shipModel(`prop-${name}`, spec.file, spec);
}

writeFileSync(join(OUT, 'env.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${join(OUT, 'env.json')}`);
if (!existsSync(join(OUT, 'CREDITS.md'))) console.warn('public/env/CREDITS.md is missing: every asset shipped needs its credit there');

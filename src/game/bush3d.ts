/**
 * The bush from real models (`envAssets.ts`): umbrella thorn trees, rocks and boulders, shrubs, clumps of dry
 * grass and fallen branches, where `growScenery` put the stage's simple shapes. Each kind is one instanced mesh
 * for each of its looks, holding only the ones near the camera (`near.ts`): found again only when the camera
 * crosses into another cell of the grid, never every frame. Past the near trees every tree is a card that faces
 * the camera, drawn from the tree itself when the stage is built, and the two dissolve into each other. Under
 * each tree lies its shadow, cast away from the sun.
 *
 * Only draws. Part of the game's chunk.
 */
import * as THREE from 'three';
import type { EnvAssets, Part } from './envAssets';
import { cellOf, gridOf, nearCell, type Grid, type Placed } from './near';
import type { Plant, Scenery } from './scenery';

export type ShaderEdit = (shader: THREE.WebGLProgramParametersWithUniforms) => void;
/** Give a material the stage's light, the headlamps and the way in (`litByLamps` in `world.ts`), with an edit of its own. */
export type Lit = <M extends THREE.Material>(material: M, extra?: { key: string; edit: ShaderEdit }) => M;

export interface Bush3D {
  group: THREE.Group;
  /** Find what is near the camera again, if it has crossed into another cell. Cheap when it has not. */
  update(eyeX: number, eyeY: number): void;
  /** The stage's colours for the time of day: `token` turns a CSS custom property into a colour. */
  applyTheme(token: (name: string) => THREE.Color): void;
  /** Which way the sun is (towards it, one long), and how dark the shadows under the trees are. */
  setSun(sun: THREE.Vector3, shadow: number): void;
  /** Everything it lights, for the sky's light (`relight` in `world.ts`). */
  materials: THREE.MeshStandardMaterial[];
  dispose(): void;
}

/** How far from the camera each kind is drawn, and over how many metres it dissolves at that edge. */
/** On a lighter level, each reach is this share of it: the far trees' cards come in closer, and less grass is drawn. */
const REACH_FULL = { tree: 100, rock: 170, stone: 80, shrub: 100, grass: 65, branch: 80 } as const;
const BAND = 18;
/** The grid's cells, in metres. */
const CELL = 30;
/** A thorn tree's height for its spread on the ground (`Plant.r`), in metres. */
const treeHeight = (tree: Plant): number => 3.2 + tree.r * 1.15 + tree.vary * 0.8;
/**
 * The kinds of thorn tree, the share of the trees each is, and how tall each stands beside an umbrella thorn of
 * the same spread: the whistling thorn is a smaller tree, the sparse acacia a taller one.
 */
const TREE_KINDS: readonly { model: 'acacia' | 'thorn' | 'acaciaTall'; share: number; tall: number }[] = [
  { model: 'acacia', share: 0.6, tall: 1 },
  { model: 'thorn', share: 0.28, tall: 0.75 },
  { model: 'acaciaTall', share: 0.12, tall: 1.25 },
];

/** A hash of the pixel, the same for every material drawn there: the near and far kinds dissolve into each other without a gap. */
const DITHER_GLSL = `
  varying float vAway;
  float ditherAt() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
`;

/** Dissolve a material past (`near`) or before (`far`) `reach` metres from the camera, on the ground, over `BAND`. */
function fading(reach: number, keep: 'near' | 'far', then?: ShaderEdit, key = ''): { key: string; edit: ShaderEdit } {
  return {
    key: `fade-${keep}-${reach}${key}`,
    edit: (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vAway;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvAway = distance(cameraPosition.xz, (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz);');
      const test = keep === 'near' ? '>' : '<=';
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${DITHER_GLSL}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (smoothstep(${(reach - BAND).toFixed(1)}, ${reach.toFixed(1)}, vAway) ${test} ditherAt()) discard;`);
      then?.(shader);
    },
  };
}

/**
 * Light on thin cut-out leaves and blades, whose own faces turn every way: lit as the ground under them is, half
 * from above, and with no shine, or the edges seen side-on catch the sky and the sun as a pale rim.
 */
const leafLight: ShaderEdit = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.6));')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = vec3(0.0);\nreflectedLight.indirectSpecular = vec3(0.0);');
};

/** A material for a look of a model: its own maps, matt, tinted later by the stage's colours (`applyTheme`). */
function lookOf(source: THREE.MeshStandardMaterial, cut: boolean, smooth = false): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    // Cut-out edges smoothed by the picture's own edge smoothing, where it has any: fuller and softer far off.
    alphaToCoverage: cut && smooth,
    // Their own roughness maps left out: matt all over, as dry bark, stone and grass are, or the sky's light glints off them.
    map: source.map,
    normalMap: source.normalMap,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
    alphaTest: cut ? 0.5 : 0,
    name: source.name,
  });
}

/** A kind's looks, the colour each is tinted towards, and the colour its albedo averages. */
interface Look {
  material: THREE.MeshStandardMaterial;
  token: string;
  mean: THREE.Color;
  /** How much darker or lighter than the token the look averages: grass in the light is paler than the plain under it is. */
  gain?: number;
}

/** Things placed once, drawn near the camera only: their matrices and tints kept, copied in when the cell changes. */
class NearSet {
  private readonly grid: Grid;
  private readonly matrices: Float32Array;
  private readonly tints: Float32Array;
  private readonly meshes: THREE.InstancedMesh[] = [];
  private at = '';

  constructor(
    private readonly items: readonly Placed[],
    place: (i: number, matrix: THREE.Matrix4) => number,
    private readonly reach: number,
    pieces: readonly { geometry: THREE.BufferGeometry; material: THREE.Material }[],
    parent: THREE.Object3D,
  ) {
    this.grid = gridOf(items, CELL);
    this.matrices = new Float32Array(items.length * 16);
    this.tints = new Float32Array(items.length * 3);
    const matrix = new THREE.Matrix4();
    items.forEach((_, i) => {
      const tone = place(i, matrix);
      matrix.toArray(this.matrices, i * 16);
      this.tints.fill(tone, i * 3, i * 3 + 3);
    });
    const most = Math.max(1, items.length);
    for (const { geometry, material } of pieces) {
      const mesh = new THREE.InstancedMesh(geometry, material, most);
      const first = this.meshes[0];
      if (first) {
        // One set of places for every look of the kind: uploaded once, drawn by each.
        mesh.instanceMatrix = first.instanceMatrix;
        mesh.instanceColor = first.instanceColor;
      } else {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage);
      }
      mesh.count = 0;
      // What is held is near the camera by design: tested against the view as a whole, it is never culled right.
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      parent.add(mesh);
    }
  }

  update(x: number, y: number): void {
    const cell = cellOf(this.grid, x, y);
    if (cell === this.at || !this.meshes.length) return;
    this.at = cell;
    const near = nearCell(this.grid, this.items, x, y, this.reach);
    const first = this.meshes[0]!;
    const places = first.instanceMatrix.array as Float32Array;
    const tints = first.instanceColor!.array as Float32Array;
    near.forEach((item, i) => {
      places.set(this.matrices.subarray(item * 16, item * 16 + 16), i * 16);
      tints.set(this.tints.subarray(item * 3, item * 3 + 3), i * 3);
    });
    for (const attribute of [first.instanceMatrix, first.instanceColor!]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, near.length * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    for (const mesh of this.meshes) mesh.count = near.length;
  }
}

/** The tree drawn once from the side into a picture, for the far trees' cards: 512 by 256, the tree's own albedo. */
function bakeTree(renderer: THREE.WebGLRenderer, tree: Part): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(512, 256, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
  const scene = new THREE.Scene();
  const flats: THREE.Material[] = [];
  for (const piece of tree.pieces) {
    const flat = new THREE.MeshBasicMaterial({ map: piece.material.map, alphaTest: piece.material.alphaTest, side: THREE.DoubleSide });
    flats.push(flat);
    scene.add(new THREE.Mesh(piece.geometry, flat));
  }
  const camera = new THREE.OrthographicCamera(-1, 1, 1, 0, -10, 10);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  const [before, clear, alpha] = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha()];
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(before);
  renderer.setClearColor(clear, alpha);
  for (const flat of flats) flat.dispose();
  return target;
}

/**
 * The bush for a stage: `bush` as `growScenery` grew it, `roadRocks` the rocks on the road, and `clumps` the grass
 * along the road (`growGrass`). `renderer` draws the far trees' picture once; `smooth` says the picture's edges are
 * smoothed (cut-out leaves use it), and `reach` is the share of the full distances each kind is drawn to.
 */
export function createBush3D(assets: EnvAssets, bush: Scenery, roadRocks: readonly Plant[], clumps: readonly Plant[], renderer: THREE.WebGLRenderer, lit: Lit, smooth: boolean, reach = 1): Bush3D {
  const REACH = Object.fromEntries(Object.entries(REACH_FULL).map(([k, v]) => [k, Math.round(v * reach)])) as Record<keyof typeof REACH_FULL, number>;
  const group = new THREE.Group();
  const looks: Look[] = [];
  const sets: NearSet[] = [];
  const spot = new THREE.Object3D();
  const placing = (x: number, y: number, turn: number, sx: number, sy: number, sz: number, matrix: THREE.Matrix4): void => {
    spot.position.set(x, 0, y);
    spot.rotation.set(0, turn, 0);
    spot.scale.set(sx, sy, sz);
    spot.updateMatrix();
    matrix.copy(spot.matrix);
  };
  /** A kind's looks, lit, dissolving at its reach: one material for each look of the part, sharing `familyMean` so their colours stay apart. */
  const kind = (part: Part, token: string, reach: number, cut = false, familyMean?: THREE.Color, gain = 1) =>
    part.pieces.map((piece) => {
      const material = lit(lookOf(piece.material, cut, smooth), cut ? fading(reach, 'near', leafLight, '-leaf') : fading(reach, 'near'));
      looks.push({ material, token, mean: familyMean ?? piece.mean, gain });
      return { geometry: piece.geometry, material };
    });

  // --- Thorn trees, near: each stage's trees shared out among the kinds, each turned and sized its own way
  const kinds = TREE_KINDS.flatMap(({ model, share, tall }) => {
    const part = assets.models[model]?.[model];
    return part ? [{ part, share, tall }] : [];
  });
  const total = kinds.reduce((sum, k) => sum + k.share, 0);
  /** Which kind each tree is: by a fixed spread of its index, so the mix is the same on every run. */
  const kindOf = (i: number): number => {
    let pick = ((i * 0.6180339887) % 1) * total;
    for (const [k, kind] of kinds.entries()) if ((pick -= kind.share) < 0) return k;
    return 0;
  };
  const trees = bush.trees;
  const treeKind = trees.map((_, i) => kindOf(i));
  const heightOf = (i: number): number => treeHeight(trees[i]!) * kinds[treeKind[i]!]!.tall;
  const baked: THREE.WebGLRenderTarget[] = [];
  kinds.forEach(({ part }, k) => {
    const leafMean = part.pieces.find((p) => /olive|branch/i.test(p.material.name))?.mean;
    const treePieces = part.pieces.map((piece) => {
      const leafy = /foliage|branch/i.test(piece.material.name);
      const cut = piece.material.alphaTest > 0;
      const material = lit(lookOf(piece.material, cut, smooth), cut ? fading(REACH.tree, 'near', leafLight, '-leaf') : fading(REACH.tree, 'near'));
      looks.push({ material, token: leafy ? '--acacia' : '--bark', mean: leafy && leafMean ? leafMean : piece.mean });
      return { geometry: piece.geometry, material };
    });
    const these = trees.flatMap((_, i) => (treeKind[i] === k ? [i] : []));
    if (!these.length) return;
    sets.push(
      new NearSet(these.map((i) => trees[i]!), (j, matrix) => {
        const i = these[j]!;
        const tree = trees[i]!;
        const h = heightOf(i);
        placing(tree.x, tree.y, tree.turn, h * (0.9 + tree.vary * 0.25), h, h * (0.95 + tree.vary * 0.1), matrix);
        return 0.8 + tree.vary * 0.3;
      }, REACH.tree, treePieces, group),
    );

    // --- Thorn trees, far: a card each, always facing the camera, from a picture of the tree
    const picture = bakeTree(renderer, part);
    baked.push(picture);
    const cardLook = new THREE.MeshStandardMaterial({ map: picture.texture, alphaTest: 0.45, roughness: 1, metalness: 0, side: THREE.DoubleSide, name: 'treeCard' });
    const card = lit(
      cardLook,
      fading(REACH.tree, 'far', (shader) => {
        // Turned about its upright to face the camera: the instance only places and sizes it. Its light as if from a canopy's top.
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `vec3 cardToEye = cameraPosition - (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            vec2 cardWay = normalize(cardToEye.xz + vec2(1e-4));
            vec3 objectNormal = normalize(vec3(cardWay.x * 0.6, 1.0, cardWay.y * 0.6));`,
          )
          .replace('#include <begin_vertex>', 'vec3 transformed = vec3(cardWay.y, 0.0, -cardWay.x) * position.x + vec3(0.0, position.y, 0.0);');
        // Darker under the canopy, where the sun does not reach.
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.25, 0.85, vMapUv.y));');
      }),
    );
    looks.push({ material: card, token: '--acacia', mean: leafMean ?? new THREE.Color(0.05, 0.08, 0.02) });
    const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), card, these.length);
    const tints = new THREE.InstancedBufferAttribute(new Float32Array(these.length * 3), 3);
    these.forEach((i, j) => {
      const tree = trees[i]!;
      const h = heightOf(i);
      // Mirrored at random, so the cards are not all the same tree.
      spot.position.set(tree.x, 0, tree.y);
      spot.rotation.set(0, 0, 0);
      spot.scale.set(h * (tree.vary > 0.5 ? 1 : -1) * (0.9 + tree.vary * 0.25), h, h);
      spot.updateMatrix();
      cards.setMatrixAt(j, spot.matrix);
      tints.setXYZ(j, 0.8 + tree.vary * 0.3, 0.8 + tree.vary * 0.3, 0.8 + tree.vary * 0.3);
    });
    cards.instanceColor = tints;
    cards.computeBoundingSphere();
    group.add(cards);
  });

  // --- The shadows under the trees: a soft, dappled patch on the ground, thrown away from the sun
  const shadowUniforms = { sunWay: { value: new THREE.Vector2(0, 1) }, sunLong: { value: 1 }, shadowDark: { value: 0.5 } };
  const shadowLook = lit(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, name: 'treeShadow' }), {
    key: 'tree-shadow',
    edit: (shader) => {
      Object.assign(shader.uniforms, shadowUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec2 sunWay;\nuniform float sunLong;\nvarying vec2 vBlob;')
        .replace(
          '#include <begin_vertex>',
          // Stretched along the way the sun throws it and moved out by the canopy's height: the instance's y scale is the tree's height.
          `vBlob = position.xz;
          float tall = length(instanceMatrix[1].xyz);
          float wide = length(instanceMatrix[0].xyz);
          vec2 side = vec2(-sunWay.y, sunWay.x);
          vec2 along = -sunWay;
          vec2 p = side * position.x + along * position.z * sunLong;
          vec2 off = along * tall * 0.78 * (sunLong - 1.0 + 0.35);
          vec3 transformed = vec3((p.x * 0.88) + off.x / wide, 0.0, (p.y * 0.88) + off.y / wide);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float shadowDark;\nvarying vec2 vBlob;')
        .replace(
          '#include <alphamap_fragment>',
          `float blobR = length(vBlob);
          float dapple = 0.75 + 0.25 * sin(vBlob.x * 9.0 + sin(vBlob.y * 7.0) * 2.0) * sin(vBlob.y * 8.0 + 1.3);
          diffuseColor.a = shadowDark * (1.0 - smoothstep(0.45, 1.0, blobR)) * dapple;`,
        );
    },
  });
  if (trees.length) {
    const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).translate(0, 0.03, 0), shadowLook, trees.length);
    trees.forEach((tree, i) => {
      const h = heightOf(i);
      const r = kinds[treeKind[i]!]!.part.radius;
      spot.position.set(tree.x, 0, tree.y);
      spot.rotation.set(0, 0, 0);
      spot.scale.set(h * 0.92 * r, h, h * 0.92 * r);
      spot.updateMatrix();
      shadows.setMatrixAt(i, spot.matrix);
    });
    shadows.frustumCulled = false;
    // After the ground and before the see-through dust.
    shadows.renderOrder = 1;
    group.add(shadows);
  }

  // --- Rocks and boulders: the small rocks one of two shapes, the big ones one of two boulders
  const rockParts = assets.models.rocks;
  const allRocks = [...bush.rocks, ...roadRocks];
  const rockKinds = [
    // The small ones drawn nearer only: far off they are a few pixels, and there are hundreds of them.
    { part: rockParts.rock_07!, pick: (r: Plant, i: number) => r.r < 0.85 && i % 2 === 0, reach: REACH.stone },
    { part: rockParts.rock_09!, pick: (r: Plant, i: number) => r.r < 0.85 && i % 2 === 1, reach: REACH.stone },
    { part: rockParts.boulder_03!, pick: (r: Plant, i: number) => r.r >= 0.85 && i % 2 === 0, reach: REACH.rock },
    { part: rockParts.boulder_04!, pick: (r: Plant, i: number) => r.r >= 0.85 && i % 2 === 1, reach: REACH.rock },
  ];
  for (const { part, pick, reach } of rockKinds) {
    const these = allRocks.filter(pick);
    if (!these.length) continue;
    sets.push(
      new NearSet(these, (i, matrix) => {
        const rock = these[i]!;
        const s = rock.r * (0.95 + rock.vary * 0.3);
        placing(rock.x, rock.y, rock.turn, s, s * (0.8 + rock.vary * 0.4), s * (0.9 + rock.vary * 0.2), matrix);
        return 0.85 + rock.vary * 0.25;
      }, reach, kind(part, '--rock', reach), group),
    );
  }

  // --- Shrubs in place of the biggest tufts, grass in place of the rest, and now and then a fallen branch
  const tufts = bush.tufts;
  const isShrub = (t: Plant): boolean => t.r > 0.8 && t.vary > 0.55;
  const isBranch = (t: Plant): boolean => t.vary < 0.03;
  const shrubs = tufts.filter(isShrub);
  const branches = tufts.filter(isBranch);
  const grass = [...tufts.filter((t) => !isShrub(t) && !isBranch(t)), ...clumps];
  const shrubParts = Object.values(assets.models.shrubs);
  const shrubMean = shrubParts[0]?.pieces[0]?.mean;
  shrubParts.forEach((part, k) => {
    const these = shrubs.filter((_, i) => i % shrubParts.length === k);
    if (!these.length) return;
    sets.push(
      new NearSet(these, (i, matrix) => {
        const shrub = these[i]!;
        const h = 0.8 + shrub.r * 0.7 + shrub.vary * 0.3;
        placing(shrub.x, shrub.y, shrub.turn, h * 1.2, h, h * 1.2, matrix);
        return 0.85 + shrub.vary * 0.3;
      }, REACH.shrub, kind(part, '--scrub', REACH.shrub, true, shrubMean, 0.85), group),
    );
  });
  const grassPart = assets.models.grass.grass!;
  // The blades' light from above, not from each card's face: a clump is lit as one soft thing.
  for (const piece of grassPart.pieces) {
    const normals = piece.geometry.getAttribute('normal');
    // The shapes are shared by every stage built this visit: softened once.
    if (!normals || piece.geometry.userData.softened) continue;
    piece.geometry.userData.softened = true;
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, normals.getX(i) * 0.35, 1, normals.getZ(i) * 0.35);
    piece.geometry.normalizeNormals();
  }
  if (grass.length) {
    sets.push(
      new NearSet(grass, (i, matrix) => {
        const tuft = grass[i]!;
        const w = 1.1 + tuft.r * 1.6;
        placing(tuft.x, tuft.y, tuft.turn, w, 0.55 + tuft.vary * 0.75, w, matrix);
        return 0.8 + tuft.vary * 0.35;
      }, REACH.grass, kind(grassPart, '--savannah', REACH.grass, true, undefined, 0.5), group),
    );
  }
  const branchPart = assets.models.branches.branches!;
  if (branches.length) {
    sets.push(
      new NearSet(branches, (i, matrix) => {
        const branch = branches[i]!;
        const s = 0.9 + branch.r * 0.8;
        placing(branch.x, branch.y, branch.turn, s, s, s, matrix);
        return 0.85 + branch.vary * 2;
      }, REACH.branch, kind(branchPart, '--bark', REACH.branch), group),
    );
  }

  const tint = new THREE.Color();
  return {
    group,
    materials: looks.map((look) => look.material),
    update(x, y) {
      for (const set of sets) set.update(x, y);
    },
    applyTheme(token) {
      for (const look of looks) {
        // The look's own albedo, moved to average the stage's colour for it: its detail kept, its colour the time of day's.
        tint.copy(token(look.token)).multiplyScalar(look.gain ?? 1);
        look.material.color.setRGB(Math.min(8, tint.r / Math.max(0.004, look.mean.r)), Math.min(8, tint.g / Math.max(0.004, look.mean.g)), Math.min(8, tint.b / Math.max(0.004, look.mean.b)));
      }
      shadowLook.color.copy(token('--stage-shade'));
    },
    setSun(sun, shadow) {
      const flat = Math.hypot(sun.x, sun.z) || 1;
      shadowUniforms.sunWay.value.set(sun.x / flat, sun.z / flat);
      // Longer the lower the sun, up to three times the patch's own length.
      const up = Math.max(0.05, sun.y / Math.hypot(sun.x, sun.y, sun.z));
      shadowUniforms.sunLong.value = Math.min(3, 1 / up);
      shadowUniforms.shadowDark.value = shadow;
    },
    dispose() {
      for (const picture of baked) picture.dispose();
      group.traverse((object) => {
        const mesh = object as THREE.InstancedMesh;
        if (mesh.isInstancedMesh) mesh.dispose();
      });
      for (const look of looks) look.material.dispose();
      shadowLook.dispose();
    },
  };
}

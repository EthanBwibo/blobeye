/**
 * The race furniture from real models (`envAssets.ts`): a truss gantry over the road at the start, at each split
 * and at the finish, where the timing takes them (`stage.startAt + START_GANTRY`, `stage.checkpoints`,
 * `stage.finishAt`), each with a banner of our own (START, SECTOR 1 to 3, FINISH, and no one's logo); waving
 * chequered flags beside the start and the finish; crowd barriers, cones and tape round the start and finish,
 * and a few at each split. Each gantry is drawn only near the camera.
 *
 * Only draws. Part of the game's chunk.
 */
import * as THREE from 'three';
import { unpacked, type EnvAssets } from './envAssets';
import type { Lit } from './bush3d';
import { Looks } from './fauna3d';
import { roadFrame } from './scenery';
import type { Stage } from './stage';

/** How far past the start line's spot the start gantry stands, as the drawn posts did. */
export const START_GANTRY = 5;
/** The gantry's banner in the model's own frame, as made: its middle, width and height, on the face towards +z. */
const BANNER = { x: 0, y: 3.435, z: 0.458, wide: 15.1, tall: 0.99 };
/** The gantry's width as made, between the outsides of its towers, and where each tower stands from its middle. */
const TRUSS = { wide: 15.16, tower: 7.1 };
/** Farther than this from the camera, in metres, a gantry is not drawn. */
const GANTRY_REACH = 420;

type Banner = 'START' | 'FINISH' | `SECTOR ${number}`;

/** A banner's picture: chequers at each end, the words on a panel in the middle. */
function bannerTexture(words: Banner): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [2048, 136];
  const g = canvas.getContext('2d')!;
  const square = canvas.height / 2;
  const panel = { from: Math.round(canvas.width * 0.3), to: Math.round(canvas.width * 0.7) };
  g.fillStyle = '#f2f2ee';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#151515';
  for (let x = 0; x < canvas.width; x += square) {
    for (let row = 0; row < 2; row++) if ((x / square + row) % 2 < 1 && (x + square <= panel.from || x >= panel.to)) g.fillRect(x, row * square, square, square);
  }
  const colours: Record<string, [string, string]> = { START: ['#1f5c33', '#f4f1e6'], FINISH: ['#8c1d12', '#f4f1e6'], SECTOR: ['#d8a12a', '#1b1408'] };
  const [panelColour, ink] = colours[words.split(' ')[0]!]!;
  g.fillStyle = panelColour;
  g.fillRect(panel.from, 0, panel.to - panel.from, canvas.height);
  g.fillStyle = ink;
  g.font = '700 104px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(words, (panel.from + panel.to) / 2, canvas.height / 2 + 4, panel.to - panel.from - 60);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A chequered flag's cloth, and the red and white of the tape. */
function patternTexture(kind: 'chequer' | 'tape'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  if (kind === 'chequer') {
    [canvas.width, canvas.height] = [256, 180];
    const square = 256 / 8;
    for (let x = 0; x < 8; x++) for (let y = 0; y < 6; y++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f0';
      g.fillRect(x * square, y * square - 12, square, square);
    }
  } else {
    [canvas.width, canvas.height] = [64, 16];
    g.fillStyle = '#f4f4f0';
    g.fillRect(0, 0, 64, 16);
    g.fillStyle = '#c8191e';
    for (let x = -16; x < 64; x += 32) {
      g.beginPath();
      g.moveTo(x, 16);
      g.lineTo(x + 16, 0);
      g.lineTo(x + 32, 0);
      g.lineTo(x + 16, 16);
      g.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** A prop's shapes and looks, moved to stand on the origin, centred over it. */
function propPieces(model: THREE.Object3D, looks: Looks): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[] {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const centre = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const pieces: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[] = [];
  model.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = unpacked(mesh, centre.clone().multiply(mesh.matrixWorld));
    pieces.push({ geometry, material: looks.of(mesh.material as THREE.Material) });
  });
  return pieces;
}

/** Waving: the cloth's far edge swings most, its edge on the pole not at all. */
function waving(time: { value: number }): { key: string; edit: (shader: THREE.WebGLProgramParametersWithUniforms) => void } {
  return {
    key: 'flag-wave',
    edit: (shader) => {
      shader.uniforms.flagTime = time;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float flagTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float seed = dot(modelMatrix[3].xz, vec2(0.37, 0.71));
          float reachOut = position.x / 1.3;
          float t = flagTime + seed;
          transformed.z += (sin(position.x * 4.2 - t * 7.0) * 0.13 + sin(position.x * 7.0 - t * 11.0 + position.y * 3.0) * 0.04) * reachOut;
          transformed.y += sin(position.x * 3.0 - t * 5.0) * 0.05 * reachOut - reachOut * reachOut * 0.08;
        }`,
      );
    },
  };
}

export interface Furniture {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  update(seconds: number, eyeX: number, eyeY: number): void;
  dispose(): void;
}

/**
 * The gantries, flags, barriers, cones and tape for a stage, from the models that have come; null without the
 * gantry, and the stage draws its own posts. `heightAt` is the road's height at a distance along it.
 */
export function createFurniture(assets: EnvAssets, stage: Stage, lit: Lit, heightAt: (along: number) => number): Furniture | null {
  const truss = assets.props.truss;
  if (!truss) return null;
  const group = new THREE.Group();
  const looks = new Looks(lit);
  const disposals: (() => void)[] = [];
  const half = stage.halfWidth;
  const scale = Math.max(1.1, (half * 2 + 4) / TRUSS.wide);
  const towerOut = TRUSS.tower * scale;

  /** A group at a distance along the road, turned so its x runs along the road and its z across it. */
  const onRoad = (along: number, across = 0): THREE.Group => {
    const { x, y, ahead, right } = roadFrame(stage, along);
    const at = new THREE.Group();
    at.position.set(x + right[0] * across, heightAt(along), y + right[1] * across);
    at.rotation.y = -Math.atan2(ahead[1], ahead[0]);
    return at;
  };

  // --- The gantries: the truss, turned to face the way the car comes, with a banner of our own over its own
  const trussPieces = propPieces(truss, looks);
  const gantries: THREE.Group[] = [];
  const gantry = (along: number, words: Banner): void => {
    const at = onRoad(along);
    const model = new THREE.Group();
    model.rotation.y = -Math.PI / 2;
    model.scale.setScalar(scale);
    for (const piece of trussPieces) model.add(new THREE.Mesh(piece.geometry, piece.material));
    const texture = bannerTexture(words);
    const banner = looks.of(new THREE.MeshStandardMaterial({ map: texture, name: `banner-${words}` }));
    disposals.push(() => texture.dispose());
    model.add(new THREE.Mesh(new THREE.PlaneGeometry(BANNER.wide, BANNER.tall).translate(BANNER.x, BANNER.y, BANNER.z), banner));
    at.add(model);
    group.add(at);
    gantries.push(at);
  };
  gantry(stage.startAt + START_GANTRY, 'START');
  stage.checkpoints.forEach((at, i) => gantry(at, `SECTOR ${i + 1}`));
  gantry(stage.finishAt, 'FINISH');

  // --- Flags: a chequered flag on a pole beside each tower at the start and the finish, its cloth out from the road
  const flagTime = { value: 0 };
  const chequer = patternTexture('chequer');
  const tape = patternTexture('tape');
  disposals.push(() => chequer.dispose(), () => tape.dispose());
  const cloth = looks.of(new THREE.MeshStandardMaterial({ map: chequer, side: THREE.DoubleSide, name: 'flag' }), waving(flagTime));
  const pole = looks.of(new THREE.MeshStandardMaterial({ color: 0x8d8d88, name: 'flagPole' }));
  const clothShape = new THREE.PlaneGeometry(1.3, 0.88, 18, 8).translate(0.65, 2.9, 0);
  const poleShape = new THREE.CylinderGeometry(0.025, 0.03, 3.4, 6).translate(0, 1.7, 0);
  for (const [along, back] of [[stage.startAt + START_GANTRY, -2.5], [stage.finishAt, 2.5]] as const) {
    for (const side of [-1, 1]) {
      const at = onRoad(along + back, side * (towerOut + 1.4));
      const flag = new THREE.Group();
      // The cloth's length across the road, away from it, so the car coming sees its face.
      flag.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      flag.add(new THREE.Mesh(poleShape, pole), new THREE.Mesh(clothShape, cloth));
      at.add(flag);
      group.add(at);
    }
  }

  // --- Barriers and cones: instanced, one set for each place, so a place out of view is not drawn
  const spot = new THREE.Object3D();
  const sets: { pieces: ReturnType<typeof propPieces>; places: THREE.Matrix4[] }[] = [];
  const barrierPieces = assets.props.barrier ? propPieces(assets.props.barrier, looks) : [];
  const conePieces = assets.props.cone ? propPieces(assets.props.cone, looks) : [];
  const place = (along: number, across: number, turn = 0): THREE.Matrix4 => {
    const at = onRoad(along, across);
    spot.position.copy(at.position);
    spot.rotation.set(0, at.rotation.y + turn, 0);
    spot.scale.setScalar(1);
    spot.updateMatrix();
    return spot.matrix.clone();
  };
  /** A place: barriers down both sides from `from` to `to`, leaving the towers at `gaps` clear, and cones at `cones`. */
  const site = (from: number, to: number, gaps: readonly number[], cones: readonly [number, number][]): void => {
    const barriers: THREE.Matrix4[] = [];
    const out = Math.max(towerOut + 1, half + 2.6);
    for (let d = from; d <= to; d += 3.2) {
      if (gaps.some((g) => Math.abs(d - g) < 2.6)) continue;
      for (const side of [-1, 1]) barriers.push(place(d, side * out));
    }
    if (barrierPieces.length && barriers.length) sets.push({ pieces: barrierPieces, places: barriers });
    if (conePieces.length && cones.length) sets.push({ pieces: conePieces, places: cones.map(([along, across]) => place(along, across, along * 1.7)) });
  };
  const start = stage.startAt + START_GANTRY;
  site(stage.startAt - 28, start + 30, [start], [
    ...[-1, 1].flatMap((side) => [0, 4, 8].map((d) => [stage.startAt + d, side * (half + 0.5)] as [number, number])),
    ...[-1, 1].map((side) => [start - 1.2, side * (towerOut - 0.9)] as [number, number]),
  ]);
  site(stage.finishAt - 36, stage.finishAt + 24, [stage.finishAt], [-1, 1].flatMap((side) => [-12, -6, 0].map((d) => [stage.finishAt + d, side * (half + 0.5)] as [number, number])));
  for (const at of stage.checkpoints) site(at - 6, at + 6, [at], [-1, 1].map((side) => [at - 1.2, side * (towerOut - 0.9)] as [number, number]));
  for (const { pieces, places } of sets) {
    for (const piece of pieces) {
      const mesh = new THREE.InstancedMesh(piece.geometry, piece.material, places.length);
      places.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  // --- Tape: red and white, on stakes behind the barriers round the start, where the crowd stands
  const tapeLook = looks.of(new THREE.MeshStandardMaterial({ map: tape, side: THREE.DoubleSide, name: 'tape' }));
  const stakes: THREE.Matrix4[] = [];
  for (const side of [-1, 1]) {
    const corners: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    let run = 0;
    let last: THREE.Vector3 | null = null;
    const out = Math.max(towerOut + 1, half + 2.6) + 4;
    for (let d = stage.startAt - 28; d <= start + 30; d += 4.5) {
      const at = onRoad(d, side * out);
      stakes.push(place(d, side * out));
      const p = at.position;
      if (last) run += p.distanceTo(last);
      last = p.clone();
      const n = corners.length / 3;
      // Sagging a little between stakes would need more corners; straight is near enough at this size.
      corners.push(p.x, p.y + 0.95, p.z, p.x, p.y + 1.03, p.z);
      uvs.push(run / 0.6, 0, run / 0.6, 1);
      if (n) index.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
    const ribbon = new THREE.BufferGeometry();
    ribbon.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    ribbon.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    ribbon.setIndex(index);
    ribbon.computeVertexNormals();
    group.add(new THREE.Mesh(ribbon, tapeLook));
  }
  const stakeShape = new THREE.CylinderGeometry(0.02, 0.025, 1.1, 5).translate(0, 0.55, 0);
  const stakeMesh = new THREE.InstancedMesh(stakeShape, looks.of(new THREE.MeshStandardMaterial({ color: 0x6b5a45, name: 'stake' })), stakes.length);
  stakes.forEach((m, i) => stakeMesh.setMatrixAt(i, m));
  stakeMesh.computeBoundingSphere();
  group.add(stakeMesh);

  let time = 0;
  return {
    group,
    materials: looks.materials,
    update(seconds, eyeX, eyeY) {
      time += seconds;
      flagTime.value = time;
      for (const at of gantries) at.visible = Math.hypot(at.position.x - eyeX, at.position.z - eyeY) < GANTRY_REACH;
    },
    dispose() {
      for (const d of disposals) d();
      looks.dispose();
    },
  };
}

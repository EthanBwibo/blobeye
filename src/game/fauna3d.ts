/**
 * The animals from real models (`envAssets.ts`): one to place for each animal on the road (`world.ts` moves them),
 * and the herds out on the plains (`herds.ts`). A rigged model plays its own movement, only while it is shown; a
 * still one is given a little life in code: the grazers on the plains lower their heads to the grass and lift
 * them again, each in its own time. Far herds are not drawn at all.
 *
 * Only draws. Part of the game's chunk.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Animal, EnvAssets } from './envAssets';
import type { Lit } from './bush3d';
import type { Fauna, Plains } from './herds';

/** How tall each animal stands, to the top of its head or horns, in metres. */
export const HEIGHT: Record<Fauna, number> = { zebra: 1.75, giraffe: 4.8, warthog: 0.85, ostrich: 2.3, flamingo: 1.4, gazelle: 1.1, wildebeest: 1.65, zebu: 1.6 };

/** The movement a rigged animal plays walking, and standing; the first it has where none is named. */
const CLIPS: Partial<Record<Fauna, { walk: string; stand: string }>> = { giraffe: { walk: '02_Walk', stand: '01_Idle_Ruminating' } };

/** The ground speed each rigged animal's walk is made for, in metres a second: played faster or slower to match. */
const STRIDE: Partial<Record<Fauna, number>> = { giraffe: 1.4, ostrich: 1.8, gazelle: 1.2 };

/** How far from the camera the herds on the plains are drawn, in metres, and the rigged ones moved. */
const REACH = { drawn: 260, moved: 140 };

/** The stage's own materials for a model's: matt, lit by the stage's sky and the headlamps. One for each of the model's, for one world. */
export class Looks {
  private readonly made = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  constructor(private readonly lit: Lit) {}

  of(source: THREE.Material, extra?: { key: string; edit: (shader: THREE.WebGLProgramParametersWithUniforms) => void }): THREE.MeshStandardMaterial {
    const key = extra ? undefined : source;
    const known = key && this.made.get(key);
    if (known) return known;
    const from = source as THREE.MeshStandardMaterial;
    const look = this.lit(
      new THREE.MeshStandardMaterial({ map: from.map, normalMap: from.normalMap, color: from.color, roughness: 1, metalness: 0, alphaTest: from.alphaTest, side: from.side, name: from.name }),
      extra,
    );
    if (key) this.made.set(key, look);
    else this.extras.push(look);
    return look;
  }

  private readonly extras: THREE.MeshStandardMaterial[] = [];
  get materials(): THREE.MeshStandardMaterial[] {
    return [...this.made.values(), ...this.extras];
  }
  dispose(): void {
    for (const m of this.materials) m.dispose();
  }
}

/** One animal to place: its object (standing on its origin, facing +x, at its height), and what moves its legs. */
export interface Placed {
  object: THREE.Object3D;
  /** Set the walk to a ground speed in metres a second (a rigged animal only), and move it on `seconds`. */
  step(speed: number, seconds: number): void;
}

/** An animal from its model: a clone of a rigged one, with its movement; a still one as its looks' shapes. */
export function placeAnimal(animal: Animal, kind: Fauna, looks: Looks): Placed {
  const height = HEIGHT[kind];
  if (!animal.rigged) {
    const group = new THREE.Group();
    for (const piece of animal.pieces) group.add(new THREE.Mesh(piece.geometry, looks.of(piece.material)));
    group.scale.setScalar(height);
    return { object: group, step: () => undefined };
  }
  const one = cloneSkinned(animal.model);
  one.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.material = looks.of(mesh.material as THREE.Material);
    // Its bounds are where the bind pose was, not where the bones have moved it.
    mesh.frustumCulled = false;
  });
  one.scale.multiplyScalar(height);
  const holder = new THREE.Group();
  holder.add(one);
  const mixer = new THREE.AnimationMixer(one);
  const named = CLIPS[kind];
  const clip = (name: string | undefined) => (name && animal.clips.find((c) => c.name === name)) || animal.clips[0];
  const walk = clip(named?.walk);
  const stand = named ? clip(named.stand) : null;
  const walking = walk ? mixer.clipAction(walk) : null;
  const standing = stand && stand !== walk ? mixer.clipAction(stand) : null;
  walking?.play();
  standing?.play();
  // Each starts at its own place in its movement.
  mixer.setTime(Math.random() * 10);
  const stride = STRIDE[kind] ?? 1.5;
  return {
    object: holder,
    step(speed, seconds) {
      if (walking) {
        const on = standing ? Math.min(1, speed / (stride * 0.3)) : 1;
        walking.setEffectiveWeight(on);
        standing?.setEffectiveWeight(1 - on);
        walking.setEffectiveTimeScale(standing ? Math.max(0.2, speed / stride) : Math.min(3, Math.max(0.35, speed / stride)));
      }
      mixer.update(seconds);
    },
  };
}

/**
 * Lower the head of a still grazer to the grass and lift it again: what is ahead of the withers and above the
 * legs turns down about the top of the neck. `long` is the animal's length for its height; each instance's own
 * moment is its `grazeAt` attribute.
 */
function grazing(long: number, reach: number): { key: string; edit: (shader: THREE.WebGLProgramParametersWithUniforms) => void; time: { value: number } } {
  const time = { value: 0 };
  const neck = (long * 0.5 - long * 0.36).toFixed(3);
  const fade = (long * 0.16).toFixed(3);
  return {
    key: `graze-${long.toFixed(2)}-${reach}`,
    time,
    edit: (shader) => {
      shader.uniforms.grazeTime = time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float grazeTime;\nattribute float grazeAt;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            // Mostly head down, now and then up to look round, and a small chew while down.
            float cycle = fract(grazeTime / 11.0 + grazeAt);
            float down = smoothstep(0.05, 0.18, cycle) * (1.0 - smoothstep(0.72, 0.85, cycle));
            float angle = down * 0.95 + sin(grazeTime * 5.0 + grazeAt * 40.0) * 0.03 * down;
            vec2 pivot = vec2(${neck}, 0.66);
            float reachOut = smoothstep(pivot.x, pivot.x + ${fade}, transformed.x) * smoothstep(0.42, 0.6, transformed.y);
            vec2 d = transformed.xy - pivot;
            float a = angle * reachOut;
            transformed.xy = pivot + vec2(d.x * cos(a) + d.y * sin(a), -d.x * sin(a) + d.y * cos(a));
            // Past the edge of the plains' reach, not drawn: its corners all in one place.
            vec3 grazeWorld = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            if (distance(cameraPosition.xz, grazeWorld.xz) > ${reach.toFixed(1)}) transformed = vec3(0.0);
          }`,
        );
    },
  };
}

/** A herder: a tall figure in a red shuka, leaning on a stick. One shape for each colour, standing on the origin, facing +x. */
function herderShapes(): { cloth: THREE.BufferGeometry; skin: THREE.BufferGeometry; wood: THREE.BufferGeometry } {
  const cloth = mergeGeometries([
    new THREE.CylinderGeometry(0.2, 0.27, 0.95, 8).translate(0, 0.98, 0),
    new THREE.CylinderGeometry(0.17, 0.21, 0.35, 8).translate(0, 1.5, 0),
  ]);
  const skin = mergeGeometries([
    new THREE.SphereGeometry(0.11, 8, 6).scale(0.9, 1.1, 0.9).translate(0.02, 1.77, 0),
    new THREE.CylinderGeometry(0.05, 0.045, 0.55, 5).translate(0, 0.27, 0.08),
    new THREE.CylinderGeometry(0.05, 0.045, 0.55, 5).translate(0, 0.27, -0.08),
    new THREE.CylinderGeometry(0.04, 0.035, 0.55, 5).rotateZ(-0.35).translate(0.12, 1.35, -0.2),
  ]);
  const wood = new THREE.CylinderGeometry(0.018, 0.018, 1.9, 4).rotateZ(-0.12).translate(0.3, 0.95, -0.24);
  return { cloth, skin, wood };
}

export interface Plains3D {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  /** Move the herds on: `seconds` since the last frame, the camera where it is on the ground. */
  update(seconds: number, eyeX: number, eyeY: number): void;
  dispose(): void;
}

/** The herds on a stage's plains (`plainsOf`), from the models that have come; a kind without one is left out. */
export function createPlains(assets: EnvAssets, plains: Plains, lit: Lit): Plains3D {
  const group = new THREE.Group();
  const looks = new Looks(lit);
  const clocks: { value: number }[] = [];
  const disposals: (() => void)[] = [];
  const spot = new THREE.Object3D();

  // --- Still grazers: every one of a kind drawn at once, each at its own moment in its grazing
  const stillKinds = [...new Set(plains.animals.map((a) => a.kind))].filter((kind) => assets.animals[kind] && !assets.animals[kind]!.rigged);
  for (const kind of stillKinds) {
    const animal = assets.animals[kind]!;
    const these = plains.animals.filter((a) => a.kind === kind);
    const graze = grazing(animal.long, REACH.drawn);
    clocks.push(graze.time);
    const at = new THREE.InstancedBufferAttribute(new Float32Array(these.map((a) => a.phase)), 1);
    for (const piece of animal.pieces) {
      const geometry = piece.geometry.clone();
      geometry.setAttribute('grazeAt', at);
      const mesh = new THREE.InstancedMesh(geometry, looks.of(piece.material, graze), these.length);
      these.forEach((a, i) => {
        const h = HEIGHT[kind] * (0.92 + a.phase * 0.16);
        spot.position.set(a.x, 0, a.y);
        spot.rotation.set(0, -a.heading, 0);
        spot.scale.setScalar(h);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
      disposals.push(() => geometry.dispose());
    }
  }

  // --- Rigged animals: each its own, moved only near the camera, pacing to and fro if it roams
  const walkers = plains.animals
    .filter((a) => assets.animals[a.kind]?.rigged)
    .map((a) => {
      const placed = placeAnimal(assets.animals[a.kind]!, a.kind, looks);
      group.add(placed.object);
      return { a, placed, t: a.phase * 40 };
    });

  // --- The herders, where a herd has one
  if (plains.herders.length) {
    const shapes = herderShapes();
    const colours = { cloth: new THREE.Color(0.42, 0.04, 0.03), skin: new THREE.Color(0.09, 0.05, 0.035), wood: new THREE.Color(0.2, 0.13, 0.07) };
    for (const [part, geometry] of Object.entries(shapes) as [keyof typeof shapes, THREE.BufferGeometry][]) {
      const material = looks.of(new THREE.MeshStandardMaterial({ color: colours[part], name: `herder-${part}` }));
      const mesh = new THREE.InstancedMesh(geometry, material, plains.herders.length);
      plains.herders.forEach((h, i) => {
        spot.position.set(h.x, 0, h.y);
        spot.rotation.set(0, -h.heading, 0);
        spot.scale.setScalar(1);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
      disposals.push(() => geometry.dispose());
    }
  }

  let time = 0;
  return {
    group,
    materials: looks.materials,
    update(seconds, eyeX, eyeY) {
      time += seconds;
      for (const clock of clocks) clock.value = time;
      for (const w of walkers) {
        const { a, placed } = w;
        const far = Math.hypot(a.x - eyeX, a.y - eyeY);
        placed.object.visible = far < REACH.drawn;
        if (!placed.object.visible) continue;
        w.t += seconds;
        let [x, y, heading, speed] = [a.x, a.y, a.heading, 0];
        if (a.roam > 0) {
          // Out and back along its line at a walk, turning round at each end.
          const pace = STRIDE[a.kind] ?? 1.5;
          const lap = (2 * a.roam) / pace;
          const s = (w.t % lap) / lap;
          const along = (s < 0.5 ? s * 2 : 2 - s * 2) - 0.5;
          x += Math.cos(a.heading) * along * a.roam;
          y += Math.sin(a.heading) * along * a.roam;
          heading = s < 0.5 ? a.heading : a.heading + Math.PI;
          speed = pace;
        }
        placed.object.position.set(x, 0, y);
        placed.object.rotation.set(0, -heading, 0);
        // Its legs only near the camera: far off, a still pose.
        placed.step(speed, far < REACH.moved ? seconds : 0);
      }
    },
    dispose() {
      for (const d of disposals) d();
      looks.dispose();
    },
  };
}

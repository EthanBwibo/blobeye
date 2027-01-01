/**
 * The animals out on the plains, away from the road: herds of zebra, gazelle and wildebeest grazing, giraffe
 * browsing beside a thorn tree, zebu cattle with their herder, and ostrich pacing in the open. They are only
 * seen: none is on the road, none can be hit, and the co-driver says nothing of them. The animals on the road
 * are in `hazards.ts`.
 *
 * Pure: where each stands is worked out once from the stage, the same on every run.
 */
import type { AnimalKind } from './hazards';
import { keepOff, scatter, type Plant } from './scenery';
import { placeAt, type Stage } from './stage';

/** Every animal with a model: the ones on the road, and the ones only seen out on the plains. */
export type Fauna = AnimalKind | 'gazelle' | 'wildebeest' | 'zebu';
/** The animals only seen on the plains: not loaded on the lite level, which draws no herds. */
export const PLAINS_ONLY: readonly Fauna[] = ['gazelle', 'wildebeest', 'zebu'];

/**
 * A group on a stage's plains: `count` of a kind about `out` metres from the road's edge on `side`, `at` metres
 * along it, within `spread` metres of each other. `roam` is how far each paces to and fro (0 stands still), and a
 * herd with `herder` has someone minding it. A group `byTree` stands beside the thorn tree nearest that place.
 */
export interface HerdSpec {
  kind: Fauna;
  at: number;
  side: 1 | -1;
  out: number;
  count: number;
  spread: number;
  roam?: number;
  herder?: boolean;
  byTree?: boolean;
}

/** One animal on the plains: where it stands, the way it faces (the game's heading), and its own moment in its movement. */
export interface Grazer {
  kind: Fauna;
  x: number;
  y: number;
  heading: number;
  /** 0 to 1: where it is in its movement, so a herd does not nod as one. */
  phase: number;
  /** How far it paces to and fro along its heading, in metres; 0 stands still. */
  roam: number;
}

export interface Plains {
  animals: Grazer[];
  /** Where each herder stands, and the way they face. */
  herders: { x: number; y: number; heading: number }[];
}

/** The nearest an animal on the plains comes to the road's edge. */
export const PLAINS_CLEAR = 12;

/** Each stage's plains, by its id. */
export const PLAINS: Readonly<Record<string, readonly HerdSpec[]>> = {
  naivasha: [
    { kind: 'zebu', at: 150, side: 1, out: 36, count: 5, spread: 11, herder: true },
    { kind: 'zebra', at: 330, side: -1, out: 50, count: 8, spread: 16 },
    { kind: 'gazelle', at: 760, side: 1, out: 28, count: 6, spread: 10 },
    { kind: 'wildebeest', at: 1250, side: -1, out: 55, count: 10, spread: 20 },
    { kind: 'giraffe', at: 1420, side: 1, out: 30, count: 2, spread: 6, byTree: true },
    { kind: 'zebra', at: 1800, side: 1, out: 40, count: 5, spread: 12 },
  ],
  'hells-gate': [
    { kind: 'gazelle', at: 380, side: 1, out: 26, count: 5, spread: 9 },
    { kind: 'zebra', at: 720, side: -1, out: 34, count: 5, spread: 12 },
    { kind: 'giraffe', at: 1250, side: 1, out: 28, count: 1, spread: 4, byTree: true },
  ],
  roysambu: [
    { kind: 'wildebeest', at: 300, side: -1, out: 48, count: 12, spread: 24 },
    { kind: 'zebu', at: 1150, side: 1, out: 34, count: 6, spread: 12, herder: true },
    { kind: 'gazelle', at: 1650, side: -1, out: 30, count: 7, spread: 11 },
    { kind: 'ostrich', at: 2000, side: 1, out: 45, count: 2, spread: 8, roam: 24 },
    { kind: 'giraffe', at: 2350, side: -1, out: 32, count: 2, spread: 6, byTree: true },
    { kind: 'zebra', at: 2450, side: -1, out: 50, count: 6, spread: 14 },
  ],
};

/**
 * Where everything on a stage's plains stands. `trees` are the stage's thorn trees (`growScenery`), for the
 * giraffe to browse beside. An animal that would come nearer the road than `PLAINS_CLEAR` is left out.
 */
export function plainsOf(stage: Stage, specs: readonly HerdSpec[], trees: readonly Plant[], seed = 125): Plains {
  const random = scatter(seed);
  const clearOf = keepOff(stage);
  const gap = stage.halfWidth + PLAINS_CLEAR;
  const plains: Plains = { animals: [], herders: [] };
  for (const spec of specs) {
    const middle = placeAt(stage, spec.at, spec.side * (stage.halfWidth + spec.out));
    // The herd faces about the same way, along the road or across it, with each animal a little off.
    const facing = middle.heading + (random() - 0.5) * Math.PI;
    let tree: Plant | undefined;
    if (spec.byTree) {
      tree = trees
        .filter((t) => clearOf(t.x, t.y, gap + t.r + 3))
        .reduce<Plant | undefined>((best, t) => (!best || Math.hypot(t.x - middle.x, t.y - middle.y) < Math.hypot(best.x - middle.x, best.y - middle.y) ? t : best), undefined);
    }
    for (let i = 0; i < spec.count; i++) {
      let x: number;
      let y: number;
      let heading: number;
      if (tree) {
        // Round the tree at the edge of its crown, facing into it to browse.
        const round = (i / spec.count) * Math.PI * 2 + random() * 0.8;
        const reach = tree.r * 0.9 + 1.2;
        x = tree.x + Math.cos(round) * reach;
        y = tree.y + Math.sin(round) * reach;
        heading = round + Math.PI + (random() - 0.5) * 0.5;
      } else {
        const a = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * spec.spread;
        x = middle.x + Math.cos(a) * r;
        y = middle.y + Math.sin(a) * r;
        heading = facing + (random() - 0.5) * 1.2;
      }
      const phase = random();
      if (!clearOf(x, y, gap + (spec.roam ?? 0))) continue;
      plains.animals.push({ kind: spec.kind, x, y, heading, phase, roam: spec.roam ?? 0 });
    }
    if (spec.herder) {
      // On the road's side of the herd, leaning on a stick and watching it.
      const at = placeAt(stage, spec.at + spec.spread * 0.6, spec.side * (stage.halfWidth + spec.out - spec.spread * 0.8));
      if (clearOf(at.x, at.y, gap)) plains.herders.push({ x: at.x, y: at.y, heading: Math.atan2(middle.y - at.y, middle.x - at.x) });
    }
  }
  return plains;
}

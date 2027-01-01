/**
 * The co-driver's pace notes: a short call before each corner and each hazard. They are worked out from
 * the stage itself (how the road bends, and what lies on it), so they stay true if the stage changes.
 * Pure functions.
 */
import type { PatchKind, Rock, Species } from './hazards';
import { poseAt, type Stage } from './stage';

export interface Corner {
  /** Where it begins and ends, as distances along the road. */
  from: number;
  to: number;
  turn: 'Left' | 'Right';
  /** 1 is the tightest, 6 is nearly straight. For a corner that tightens, this is how it starts. */
  grade: number;
  change: 'tightens' | 'opens' | 'long' | null;
  /** Tight and turning right back on itself: the handbrake's corner. */
  hairpin?: boolean;
}

/** How much care a call asks for: none, or one to three exclamation marks. */
export type Caution = 0 | 1 | 2 | 3;

/** What a call warns of, for the icon on the screen. */
export type Sign =
  | { kind: 'corner'; turn: Corner['turn']; grade: number; change: Corner['change']; caution: Caution; hairpin?: boolean }
  | { kind: 'crest' | 'water' | 'bridge' | 'sand' | 'mud' | 'washout' | 'grid'; caution: Caution }
  | { kind: 'animals'; animal?: 'zebra' | Species; caution: Caution }
  | { kind: 'rocks' | 'branch'; side: Corner['turn']; caution: Caution };

export interface Note {
  /** Where the thing it warns of begins and ends, as distances along the road. */
  at: number;
  to: number;
  /** The call as it is written down. */
  text: string;
  /** The call as the co-driver says it. */
  say: string;
  sign: Sign;
}

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'] as const;

/** A tight corner asks for care, more so when it tightens. */
export function cornerCaution(grade: number, change: Corner['change']): Caution {
  const tightens = change === 'tightens';
  if (grade <= 1) return tightens ? 3 : 2;
  if (grade === 2) return tightens ? 2 : 1;
  return grade === 3 && tightens ? 1 : 0;
}

/** What the co-driver calls for a hairpin, written and said. */
export const HAIRPIN_CALL = 'Hairpin, handbrake!';

/** The note for a corner: "Left 4, tightens", said as "Left four, tightens". */
export function cornerNote(c: Corner): Note {
  if (c.hairpin) return { at: c.from, to: c.to, text: HAIRPIN_CALL, say: HAIRPIN_CALL, sign: { kind: 'corner', turn: c.turn, grade: 1, change: null, caution: 3, hairpin: true } };
  const tail = c.change ? `, ${c.change}` : '';
  return {
    at: c.from,
    to: c.to,
    text: `${c.turn} ${c.grade}${tail}`,
    say: `${c.turn} ${NUMBERS[c.grade] ?? c.grade}${tail}`,
    sign: { kind: 'corner', turn: c.turn, grade: c.grade, change: c.change, caution: cornerCaution(c.grade, c.change) },
  };
}

export const NOTES = {
  /** A call goes up this many metres before what it warns of, and stays this far into it. At most `most` are up at once. */
  ahead: 160,
  hold: 12,
  most: 3,
  /** Rocks closer together than this, in metres, are one field. */
  field: 85,
  /** The road's bend is read every `step` metres, across a stretch `window` metres long. */
  step: 5,
  window: 20,
  /** Less bend than this, in radians per metre, is a straight. */
  straight: 0.0035,
  /** A bend shorter than this is not worth a call. */
  shortest: 30,
  /** A bend longer than this is called in pieces. */
  longest: 170,
  /** Bend, in radians per metre, below which a corner is a 6, a 5, a 4, a 3 and a 2. Tighter than the last is a 1. */
  grades: [0.006, 0.0085, 0.0115, 0.0155, 0.025],
  /** A corner is a hairpin when somewhere it bends at least this sharply (radians per metre: about a 22 m radius) and in all it turns at least this far (radians). */
  hairpinBend: 0.045,
  hairpinTurn: 2.4,
} as const;

const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How sharply the road bends at a distance along it, in radians per metre. Positive is to the right. */
export function bendAt(stage: Stage, along: number): number {
  const half = NOTES.window / 2;
  return turnBetween(poseAt(stage, along - half).heading, poseAt(stage, along + half).heading) / NOTES.window;
}

/** The grade for a bend: 1 for the tightest, 6 for the gentlest. */
export function gradeOf(bend: number): number {
  const gentler = NOTES.grades.findIndex((limit) => Math.abs(bend) < limit);
  return gentler < 0 ? 1 : 6 - gentler;
}

/** The corners of a stage, in order, between its start and its finish. */
export function corners(stage: Stage): Corner[] {
  const bends: number[] = [];
  for (let d = stage.startAt; d <= stage.finishAt; d += NOTES.step) bends.push(bendAt(stage, d));
  const sideOf = (bend: number) => (Math.abs(bend) < NOTES.straight ? 0 : Math.sign(bend));
  const tightest = (from: number, to: number) => bends.slice(from, Math.max(from + 1, to)).reduce((most, b) => Math.max(most, Math.abs(b)), 0);

  const found: Corner[] = [];
  let i = 0;
  while (i < bends.length) {
    const side = sideOf(bends[i]!);
    let end = i + 1;
    while (end < bends.length && sideOf(bends[end]!) === side) end++;
    const length = (end - i) * NOTES.step;
    if (side !== 0 && length >= NOTES.shortest) {
      // A long bend is called in equal pieces, each with its own grade.
      const pieces = Math.ceil(length / NOTES.longest);
      for (let p = 0; p < pieces; p++) {
        const a = i + Math.round(((end - i) * p) / pieces);
        const b = i + Math.round(((end - i) * (p + 1)) / pieces);
        const middle = (a + b) >> 1;
        const [early, late] = [gradeOf(tightest(a, middle)), gradeOf(tightest(middle, b))];
        const change = late < early ? 'tightens' : late > early ? 'opens' : (b - a) * NOTES.step > 120 ? 'long' : null;
        const turned = Math.abs(bends.slice(a, b).reduce((sum, bend) => sum + bend, 0) * NOTES.step);
        const corner: Corner = { from: stage.startAt + a * NOTES.step, to: stage.startAt + b * NOTES.step, turn: side > 0 ? 'Right' : 'Left', grade: early, change };
        if (tightest(a, b) >= NOTES.hairpinBend && turned >= NOTES.hairpinTurn) Object.assign(corner, { grade: 1, change: null, hairpin: true });
        found.push(corner);
      }
    }
    i = end;
  }
  return found;
}

/** Rocks lying close together are one field, and get one call. A gap longer than `NOTES.field` starts another. */
export function rockFields(rocks: readonly Rock[]): Rock[][] {
  const fields: Rock[][] = [];
  for (const rock of [...rocks].sort((a, b) => a.along - b.along)) {
    const last = fields[fields.length - 1];
    if (last && rock.along - last[last.length - 1]!.along < NOTES.field) last.push(rock);
    else fields.push([rock]);
  }
  return fields;
}

/** What the co-driver calls for each kind of stretch of road. Spoken calls are kept to a word or two, so they are over before the car is there. */
export const PATCH_CALLS: Record<PatchKind, { text: string; say: string; caution: Caution }> = {
  sand: { text: 'Sand, it slides', say: 'Sand', caution: 1 },
  mud: { text: 'Mud, slippery', say: 'Mud!', caution: 2 },
  washout: { text: 'Washout!', say: 'Washout!', caution: 2 },
  grid: { text: 'Cattle grid', say: 'Cattle grid', caution: 0 },
  splash: { text: 'Splash', say: 'Splash', caution: 1 },
};

/** Every call for a stage, in the order they come: its corners, and what lies on the road. */
export function paceNotes(stage: Stage): Note[] {
  const notes: Note[] = corners(stage).map(cornerNote);
  const { water, bridge, zebra, crests } = stage.hazards;
  const onStage = (at: number) => at > stage.startAt && at < stage.finishAt;
  for (const rocks of rockFields(stage.hazards.rocks)) {
    const lean = rocks.reduce((sum, rock) => sum + rock.across, 0);
    const at = Math.min(...rocks.map((rock) => rock.along - rock.r));
    const to = Math.max(...rocks.map((rock) => rock.along + rock.r));
    const right = lean > 0;
    if (onStage(at)) {
      notes.push({
        at,
        to,
        text: right ? 'Rocks on the right, keep left' : 'Rocks on the left, keep right',
        say: right ? 'Rocks, keep left' : 'Rocks, keep right',
        sign: { kind: 'rocks', side: right ? 'Right' : 'Left', caution: 2 },
      });
    }
  }
  if (onStage(water.from)) notes.push({ at: water.from, to: water.to, text: 'Water!', say: 'Water!', sign: { kind: 'water', caution: 1 } });
  if (onStage(bridge.from)) notes.push({ at: bridge.from - bridge.taper, to: bridge.to, text: 'Narrow bridge', say: 'Narrow bridge', sign: { kind: 'bridge', caution: 2 } });
  if (zebra.count && onStage(zebra.at)) notes.push({ at: zebra.at - 4, to: zebra.at, text: 'Caution, zebra!', say: 'Zebra!', sign: { kind: 'animals', animal: 'zebra', caution: 3 } });
  for (const patch of stage.hazards.patches ?? []) {
    if (!onStage(patch.from)) continue;
    const call = PATCH_CALLS[patch.kind];
    notes.push({ at: patch.from, to: patch.to, text: call.text, say: call.say, sign: patch.kind === 'splash' ? { kind: 'water', caution: call.caution } : { kind: patch.kind, caution: call.caution } });
  }
  for (const branch of stage.hazards.branches ?? []) {
    if (!onStage(branch.along)) continue;
    const right = branch.side > 0;
    notes.push({
      at: branch.along,
      to: branch.along,
      text: right ? 'Branch on the right, keep left' : 'Branch on the left, keep right',
      say: right ? 'Branch, keep left' : 'Branch, keep right',
      sign: { kind: 'branch', side: right ? 'Right' : 'Left', caution: 2 },
    });
  }
  for (const group of stage.hazards.animals ?? []) {
    if (!onStage(group.at)) continue;
    // Flamingos keep to the water beside the road: nothing to call.
    if (group.kind === 'giraffe') notes.push({ at: group.at - 4, to: group.at, text: 'Caution, giraffe!', say: 'Giraffe crossing!', sign: { kind: 'animals', animal: 'giraffe', caution: 3 } });
    if (group.kind === 'warthog') notes.push({ at: group.at - 4, to: group.at, text: 'Warthogs!', say: 'Warthogs, caution!', sign: { kind: 'animals', animal: 'warthog', caution: 2 } });
    if (group.kind === 'ostrich') {
      const right = group.side > 0;
      notes.push({ at: group.at, to: group.at, text: right ? 'Ostrich on the right' : 'Ostrich on the left', say: right ? 'Ostrich right!' : 'Ostrich left!', sign: { kind: 'animals', animal: 'ostrich', caution: 1 } });
    }
  }
  for (const crest of crests) if (crest.height > 0 && onStage(crest.at)) notes.push({ at: crest.at - crest.reach, to: crest.at, text: 'Crest, keep it flat', say: 'Over crest', sign: { kind: 'crest', caution: 1 } });
  return notes.sort((a, b) => a.at - b.at);
}

/** How one call leads to the next: straight into it, just after it, or this many metres on, to the nearest ten. */
export type Link = 'into' | 'and' | number;

/** Less road than this, in metres, between the end of one call and the start of the next is "into"; less than `and` is "and". */
export const LINKS = { into: 15, and: 40 } as const;

export function linkBetween(from: Pick<Note, 'to'>, next: Pick<Note, 'at'>): Link {
  const gap = next.at - from.to;
  if (gap < LINKS.into) return 'into';
  if (gap < LINKS.and) return 'and';
  return Math.round(gap / 10) * 10;
}

/** One call on the screen: its place in the notes, and how it leads to the one after it on the screen, if there is one. */
export interface Shown {
  index: number;
  link: Link | null;
}

/**
 * The calls to show at a distance along the road: each thing coming within `NOTES.ahead` of the car, and
 * one just passed until the car is `NOTES.hold` into it, up to `NOTES.most` of them. Empty on a quiet stretch.
 */
export function stripAt(notes: readonly Pick<Note, 'at' | 'to'>[], progress: number): Shown[] {
  const first = notes.findIndex((note) => progress < note.at + NOTES.hold);
  if (first < 0 || notes[first]!.at - progress > NOTES.ahead) return [];
  const shown: Shown[] = [{ index: first, link: null }];
  for (let i = first + 1; i < notes.length && shown.length < NOTES.most && notes[i]!.at - progress <= NOTES.ahead; i++) {
    shown[shown.length - 1]!.link = linkBetween(notes[i - 1]!, notes[i]!);
    shown.push({ index: i, link: null });
  }
  return shown;
}

import { describe, expect, it } from 'vitest';
import { HAZARDS, NO_HAZARDS } from './hazards';
import { LINKS, NOTES, bendAt, cornerNote, corners, gradeOf, linkBetween, paceNotes, stripAt, type Note } from './notes';
import { buildStage, type Spot } from './stage';

const stage = buildStage();
const bare = buildStage(undefined, undefined, undefined, NO_HAZARDS);
const CORNER = /^(Left|Right) [1-6](, (tightens|opens|long))?$/;

describe('reading the road', () => {
  it('grades a bend from 1, the tightest, to 6', () => {
    expect(gradeOf(0.004)).toBe(6);
    expect(gradeOf(-0.004)).toBe(6);
    expect(gradeOf(0.01)).toBe(4);
    expect(gradeOf(0.02)).toBe(2);
    expect(gradeOf(-0.05)).toBe(1);
  });

  it('tells left from right', () => {
    // East, then south on the page: y grows, which is a turn to the right. And the other way.
    const right: Spot[] = [[0, 0], [150, 0], [300, 0], [380, 60], [400, 150], [400, 300], [400, 450]];
    const left = right.map(([x, y]) => [x, -y] as Spot);
    const [r, l] = [buildStage(right, 1, 4, NO_HAZARDS), buildStage(left, 1, 4, NO_HAZARDS)];
    expect(bendAt(r, 340)).toBeGreaterThan(NOTES.straight);
    expect(bendAt(l, 340)).toBeLessThan(-NOTES.straight);
    expect(bendAt(r, 80)).toBeCloseTo(0, 3);
    expect(new Set(corners(r).map((c) => c.turn))).toEqual(new Set(['Right']));
    expect(new Set(corners(l).map((c) => c.turn))).toEqual(new Set(['Left']));
    // The bend is found where it is: after the first straight, and over before the last one ends.
    const found = corners(r);
    expect(found[0]!.from).toBeGreaterThan(200);
    expect(found[found.length - 1]!.to).toBeLessThan(r.finishAt - 100);
    for (const note of paceNotes(r)) expect(note.text).toMatch(/^Right [1-6]/);
    // A mirrored road gets the same calls, mirrored.
    expect(paceNotes(l).map((n) => n.text)).toEqual(paceNotes(r).map((n) => n.text.replace('Right', 'Left')));
  });

  it('finds the corners of the stage in order, without overlap', () => {
    const found = corners(stage);
    expect(found.length).toBeGreaterThan(8);
    found.forEach((corner, i) => {
      expect(corner.to).toBeGreaterThan(corner.from);
      expect(corner.to - corner.from).toBeLessThanOrEqual(NOTES.longest + NOTES.step);
      expect(corner.grade).toBeGreaterThanOrEqual(1);
      expect(corner.grade).toBeLessThanOrEqual(6);
      if (i) expect(corner.from).toBeGreaterThanOrEqual(found[i - 1]!.to);
    });
    expect(new Set(found.map((c) => c.turn))).toEqual(new Set(['Left', 'Right']));
    // The stage has corners that tighten, and it has easy ones and hard ones.
    expect(found.some((c) => c.change === 'tightens')).toBe(true);
    expect(Math.min(...found.map((c) => c.grade))).toBeLessThanOrEqual(3);
    expect(Math.max(...found.map((c) => c.grade))).toBeGreaterThanOrEqual(5);
  });

  it('calls a corner by how it starts when it tightens', () => {
    for (const corner of corners(stage)) {
      const half = (corner.from + corner.to) / 2;
      const tightest = (from: number, to: number) => {
        let most = 0;
        for (let d = from; d < to; d += NOTES.step) most = Math.max(most, Math.abs(bendAt(stage, d)));
        return gradeOf(most);
      };
      if (corner.change === 'tightens') expect(tightest(half, corner.to)).toBeLessThan(corner.grade);
      if (corner.change === 'opens') expect(tightest(half, corner.to)).toBeGreaterThan(corner.grade);
    }
  });
});

describe('the pace notes', () => {
  const notes = paceNotes(stage);
  const texts = notes.map((n) => n.text);

  it('call every hazard, each before it is reached', () => {
    const { rocks, water, bridge, zebra } = HAZARDS;
    const crest = HAZARDS.crests[0]!;
    const at = (text: string) => notes.find((n) => n.text === text)!.at;
    expect(at('Water!')).toBe(water.from);
    expect(at('Crest, keep it flat')).toBe(crest.at - crest.reach);
    expect(at('Narrow bridge')).toBe(bridge.from - bridge.taper);
    expect(at('Caution, zebra!')).toBeLessThan(zebra.at);
    // The rocks are on the right, so the way past is on the left.
    expect(at('Rocks on the right, keep left')).toBeLessThan(Math.min(...rocks.map((r) => r.along)));
  });

  it('say which side the rocks are on', () => {
    const mirrored = buildStage(undefined, undefined, undefined, { ...HAZARDS, rocks: HAZARDS.rocks.map((r) => ({ ...r, across: -r.across })) });
    expect(paceNotes(mirrored).map((n) => n.text)).toContain('Rocks on the left, keep right');
  });

  it('are in the order they come, and everything else is a corner', () => {
    expect(notes.map((n) => n.at)).toEqual([...notes.map((n) => n.at)].sort((a, b) => a - b));
    const hazards = [
      'Water!',
      'Crest, keep it flat',
      'Narrow bridge',
      'Caution, zebra!',
      'Rocks on the right, keep left',
      'Mud, slippery',
      'Branch on the left, keep right',
      'Caution, giraffe!',
    ];
    for (const text of texts) if (!hazards.includes(text)) expect(text).toMatch(CORNER);
    expect(texts.filter((t) => hazards.includes(t))).toHaveLength(hazards.length);
  });

  it('have nothing but corners to call on a bare stage', () => {
    const plain = paceNotes(bare).map((n) => n.text);
    expect(plain.length).toBe(corners(bare).length);
    for (const text of plain) expect(text).toMatch(CORNER);
  });
});

describe('the calls on the screen', () => {
  const corner = (at: number, turn: 'Left' | 'Right', grade: number): Note => cornerNote({ from: at, to: at + 40, turn, grade, change: null });
  const notes: Note[] = [corner(200, 'Left', 4), { at: 240, to: 260, text: 'Water!', say: 'Caution, water', sign: { kind: 'water', caution: 1 } }, corner(600, 'Right', 3)];
  const indices = (progress: number) => stripAt(notes, progress).map((s) => s.index);

  it('is quiet until the next thing is close', () => {
    expect(stripAt(notes, 0)).toEqual([]);
    expect(stripAt(notes, 200 - NOTES.ahead - 1)).toEqual([]);
    expect(stripAt(notes, 400)).toEqual([]);
    expect(stripAt([], 100)).toEqual([]);
  });

  it('goes up before the corner and stays a moment into it', () => {
    expect(indices(200 - NOTES.ahead)[0]).toBe(0);
    expect(indices(200 + NOTES.hold - 1)[0]).toBe(0);
    expect(indices(200 + NOTES.hold)[0]).toBe(1);
  });

  it('shows what comes soon after it, and how they join', () => {
    // The water starts where the corner ends: into it. The next corner is too far off to show yet.
    expect(stripAt(notes, 180)).toEqual([{ index: 0, link: 'into' }, { index: 1, link: null }]);
    expect(indices(230)).toEqual([1]);
    expect(indices(560)).toEqual([2]);
  });

  it('shows at most a few', () => {
    const run = [0, 1, 2, 3, 4].map((i) => corner(300 + i * 30, i % 2 ? 'Left' : 'Right', 4));
    expect(stripAt(run, 260)).toHaveLength(NOTES.most);
  });

  it('says "into" for a call straight after, "and" just after, and otherwise how far on, to ten metres', () => {
    expect(linkBetween({ to: 100 }, { at: 100 + LINKS.into - 1 })).toBe('into');
    // A hazard inside a corner comes with it.
    expect(linkBetween({ to: 100 }, { at: 80 })).toBe('into');
    expect(linkBetween({ to: 100 }, { at: 100 + LINKS.into })).toBe('and');
    expect(linkBetween({ to: 100 }, { at: 100 + LINKS.and })).toBe(40);
    expect(linkBetween({ to: 100 }, { at: 163 })).toBe(60);
  });

  it('has nothing left to say after the last one', () => {
    expect(stripAt(notes, 600 + NOTES.hold)).toEqual([]);
  });

  it('gives every call on the stage its turn at the front', () => {
    const all = paceNotes(stage);
    const shown = new Set<number>();
    for (let d = stage.startAt; d < stage.finishAt; d += 1) {
      const first = stripAt(all, d)[0];
      if (first) shown.add(first.index);
    }
    expect(shown.size).toBe(all.length);
  });

  it('knows where each call ends as well as where it starts', () => {
    for (const note of paceNotes(stage)) expect(note.to).toBeGreaterThanOrEqual(note.at);
  });
});

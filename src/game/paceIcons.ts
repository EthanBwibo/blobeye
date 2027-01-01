/**
 * The pace-note cards, as HTML strings with inline SVG: one card a call. A corner is a dark card with a
 * bent arrow, bent further the tighter the corner, and its number, both in the corner's colour (red, amber
 * or green by grade). A hazard is a yellow warning card with a black symbol and its name. Either may carry
 * chips for how it goes on (tightens, opens, long, keep left...) and a red badge of one to three
 * exclamation marks for the care it asks. All drawn here; the layout and colours are in rally.css.
 */
import type { Species } from './hazards';
import type { Caution, Link, Note, Sign } from './notes';

const n = (v: number) => (Math.round(v * 10) / 10).toString();

/** The colour a call is drawn in: by grade for a corner (1 to 2 red, 3 to 4 amber, 5 to 6 green), and one warning colour for any hazard. */
export type Tone = 'red' | 'amber' | 'green' | 'hazard';

/** How severe a corner of a grade is, as its colour. */
export function cornerTone(grade: number): Exclude<Tone, 'hazard'> {
  const g = Math.round(grade);
  return g <= 2 ? 'red' : g <= 4 ? 'amber' : 'green';
}

export const tone = (sign: Sign): Tone => (sign.kind === 'corner' ? cornerTone(sign.grade) : 'hazard');

/** How far each grade of corner turns its arrow, in degrees, and the radius it turns on. 1 is the tightest, 6 nearly straight. */
export const ARROW_TURN = [0, 150, 120, 95, 72, 48, 26] as const;
const ARROW_RADIUS = [0, 16, 20, 25, 31, 40, 58] as const;
/** A hairpin turns right back on itself, and comes a little way back down. */
export const HAIRPIN_TURN = 180;

/** A piece of an arrow: straight on for `line`, or round to the right through `turn` degrees on a radius of `r`. */
type Piece = { line: number } | { turn: number; r: number };

const STROKE = 13;
const HEAD = { length: 25, half: 18 };
/** The arrow fits in this much of its 100 by 100 box, line width and head included. */
const FIT = 90;

/** Follow the pieces from (x, y), heading up the screen: the path, where it ends and which way it is then going. */
function trace(pieces: readonly Piece[], x: number, y: number, scale: number) {
  let heading = 0;
  let [px, py] = [x, y];
  let d = `M${n(px)} ${n(py)}`;
  const points: [number, number][] = [[px, py]];
  for (const piece of pieces) {
    if ('line' in piece) {
      [px, py] = [px + Math.sin(heading) * piece.line * scale, py - Math.cos(heading) * piece.line * scale];
      d += `L${n(px)} ${n(py)}`;
      points.push([px, py]);
      continue;
    }
    const r = piece.r * scale;
    const turn = (piece.turn * Math.PI) / 180;
    // The centre of the turn is to the right of the way the arrow is going.
    const [cx, cy] = [px + Math.cos(heading) * r, py + Math.sin(heading) * r];
    for (let s = 1; s <= 8; s++) {
      const h = heading + (turn * s) / 8;
      points.push([cx - Math.cos(h) * r, cy - Math.sin(h) * r]);
    }
    heading += turn;
    [px, py] = [cx - Math.cos(heading) * r, cy - Math.sin(heading) * r];
    d += `A${n(r)} ${n(r)} 0 ${turn > Math.PI ? 1 : 0} 1 ${n(px)} ${n(py)}`;
  }
  const [tx, ty] = [Math.sin(heading), -Math.cos(heading)];
  const [nx, ny] = [-ty, tx];
  const tip: [number, number] = [px + tx * HEAD.length, py + ty * HEAD.length];
  const wing = (side: number): [number, number] => [px + nx * HEAD.half * side - tx * 2, py + ny * HEAD.half * side - ty * 2];
  const [a, b] = [wing(1), wing(-1)];
  points.push(tip, a, b);
  const head = `M${n(tip[0])} ${n(tip[1])}L${n(a[0])} ${n(a[1])}L${n(px + tx * 4)} ${n(py + ty * 4)}L${n(b[0])} ${n(b[1])}Z`;
  return { d, head, tip, points };
}

/** The arrow for a run of pieces turning right, scaled down if need be and centred in a 100 by 100 box. */
export function arrowPath(pieces: readonly Piece[]): { line: string; head: string; end: [number, number] } {
  const box = (points: [number, number][]) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const pad = STROKE / 2;
  const first = box(trace(pieces, 0, 0, 1).points);
  const scale = Math.min(1, (FIT - 2 * pad) / Math.max(first.x1 - first.x0, first.y1 - first.y0));
  const sized = box(trace(pieces, 0, 0, scale).points);
  const [x, y] = [50 - (sized.x0 + sized.x1) / 2, 50 - (sized.y0 + sized.y1) / 2];
  const { d, head, tip } = trace(pieces, x, y, scale);
  return { line: d, head, end: tip };
}

const STEM = 30;

/** The pieces of a corner's arrow: a stem, then the turn, which tightens or opens halfway round if the corner does. */
export function cornerPieces(grade: number, change: Extract<Sign, { kind: 'corner' }>['change'], hairpin = false): Piece[] {
  if (hairpin) return [{ line: STEM }, { turn: HAIRPIN_TURN, r: 15 }, { line: 16 }];
  const g = Math.min(6, Math.max(1, Math.round(grade)));
  const [turn, r] = [ARROW_TURN[g]!, ARROW_RADIUS[g]!];
  if (change === 'tightens') return [{ line: STEM }, { turn: turn / 2, r: r * 1.5 }, { turn: turn / 2, r: r * 0.6 }];
  if (change === 'opens') return [{ line: STEM }, { turn: turn / 2, r: r * 0.6 }, { turn: turn / 2, r: r * 1.5 }];
  return [{ line: STEM }, { turn, r }];
}

/** Drawn for the right; a left is the mirror of it. */
const MIRROR = ' transform="matrix(-1 0 0 1 100 0)"';
const mirror = (side: 'Left' | 'Right', body: string) => (side === 'Left' ? `<g${MIRROR}>${body}</g>` : body);

function cornerBody(sign: Extract<Sign, { kind: 'corner' }>): string {
  const { line, head } = arrowPath(cornerPieces(sign.grade, sign.change, sign.hairpin));
  return mirror(sign.turn, `<path d="${line}" fill="none" stroke="currentColor" stroke-width="${STROKE}"/><path d="${head}" fill="currentColor" stroke="currentColor" stroke-width="3"/>`);
}

const line = (d: string, width: number) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}"/>`;
const fill = (d: string) => `<path d="${d}" fill="currentColor"/>`;
/** Marks in the card's own colour, cut out of a shape: a zebra's stripes, a giraffe's patches. */
const cut = (d: string, width: number) => `<path d="${d}" fill="none" class="cut" stroke-width="${width}"/>`;
/** A chevron to the left of the road: keep this side. Drawn for a hazard on the right. */
const KEEP = line('M34 30L16 46L34 62', 9);

const ICONS: Record<Exclude<Sign['kind'], 'corner' | 'animals' | 'rocks' | 'branch'>, string> = {
  crest: line('M6 86H94', 6) + fill('M10 86C30 86 34 46 50 46S70 86 90 86Z') + line('M32 32L50 14L68 32', 9),
  water: [30, 52, 74].map((y) => line(`M8 ${y}q10.5 -10 21 0t21 0t21 0t21 0`, 8)).join(''),
  // The road narrowing onto planks.
  bridge: line('M18 94V74Q18 60 32 52V8M82 94V74Q82 60 68 52V8', 8) + line('M40 16H60M40 30H60M40 44H60', 6),
  // Drifts across the road, and grains blowing off them.
  sand: fill('M4 80Q26 58 50 72T96 64V92H4Z') + [[20, 44], [38, 32], [58, 44], [76, 30], [88, 48], [30, 58]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="currentColor"/>`).join(''),
  // A wheel throwing up a puddle.
  mud:
    fill('M6 84Q28 74 50 82T94 82V94H6Z') +
    `<circle cx="50" cy="46" r="22" fill="none" stroke="currentColor" stroke-width="9"/><circle cx="50" cy="46" r="6" fill="currentColor"/>` +
    line('M20 54L8 46M22 68L6 70M80 54L92 46M78 68L94 70', 6),
  // The road broken by a gash across it.
  washout: fill('M6 28H40L34 48L46 58L38 74H6Z') + fill('M94 28H58L64 46L52 58L62 74H94Z') + line('M6 88H94', 6),
  // Bars across the road between two posts.
  grid: line('M12 20V88M88 20V88', 9) + [34, 47, 60, 73].map((y) => line(`M12 ${y}H88`, 5)).join(''),
};

/** Rocks or a branch on one side of the road, and a chevron to keep to the other. Drawn for the right. */
const SIDE_ICONS: Record<'rocks' | 'branch', string> = {
  rocks: line('M4 90H96', 6) + fill('M46 88L52 62L66 52L80 60L84 88Z') + fill('M72 88L80 70L92 66L97 80V88Z') + KEEP,
  branch: line('M4 92H96', 6) + line('M96 76L38 54', 10) + line('M62 63L56 42M80 69L88 50M50 58L40 42', 6) + KEEP,
};

/** Each animal the co-driver calls, side on, facing right: body filled, legs as strokes. */
const ANIMALS: Record<'zebra' | Species, string> = {
  zebra:
    fill('M16 46Q16 36 28 36H62L72 20Q75 15 81 17L92 29Q94 33 89 35L81 32L75 46Q72 56 62 56H30Q16 56 16 46Z') +
    line('M26 54L24 90M36 56L38 90M58 56L56 90M66 54L70 90M17 42L8 58', 6) +
    cut('M34 38L30 54M44 38L42 55M54 38L54 55M64 35L66 48M73 24L79 32', 4),
  giraffe:
    fill('M22 52Q22 40 36 40H56Q66 40 67 48Q68 58 56 60H34Q22 60 22 52Z') +
    line('M60 46L72 12', 10) +
    fill('M66 8Q72 2 80 6L88 14L78 17L70 15Z') +
    line('M70 7L68 1M75 5L77 0', 3) +
    line('M28 58L26 94M38 60L40 94M54 60L52 94M62 58L66 94M23 50L14 64', 5) +
    cut('M34 46h4M46 45h4M56 50h3M40 53h4', 4),
  warthog:
    fill('M12 62Q12 44 32 42H60Q70 42 76 50L90 56Q95 61 90 67L80 69Q74 76 62 76H30Q12 76 12 62Z') +
    fill('M68 46L72 34L78 48Z') +
    line('M24 74L22 92M34 76L34 92M60 76L60 92M70 74L72 92M14 56Q6 44 10 32', 6) +
    cut('M86 60Q93 54 90 46M80 63Q86 56 84 50', 3),
  ostrich:
    fill('M14 52Q18 34 44 34Q64 34 66 48Q62 60 44 62Q22 62 14 52Z') +
    line('M62 42Q68 28 66 10', 6) +
    fill('M60 8Q66 2 74 5L82 8L74 11Q67 13 62 11Z') +
    line('M40 60L34 78L42 94M50 60L56 78L48 94M15 48L4 40M15 54L4 56', 5),
  flamingo:
    fill('M14 52Q18 34 44 34Q64 34 66 48Q62 60 44 62Q22 62 14 52Z') +
    line('M62 42Q72 26 62 18Q54 12 60 6', 6) +
    line('M46 60L46 94M46 76L36 70', 4),
};

/** The co-driver's own calls off the notes: the headlights, and the car facing back down the road. */
export const LIGHTS_ICON = fill('M50 22Q18 22 18 50T50 78Z') + line('M60 30H90M60 50H94M60 70H90', 8);
export const TURN_ICON = (() => {
  const { line: d, head } = arrowPath(cornerPieces(1, null, true));
  return `<g${MIRROR}><path d="${d}" fill="none" stroke="currentColor" stroke-width="${STROKE}"/><path d="${head}" fill="currentColor" stroke="currentColor" stroke-width="3"/></g>`;
})();

/** Every line in an icon has rounded ends and joins. */
const ROUND = 'stroke-linecap="round" stroke-linejoin="round"';

/** An icon from its drawing, as inline SVG. */
export const svg = (body: string, kind = 'glyph'): string => `<svg viewBox="0 0 100 100" class="${kind}" ${ROUND} aria-hidden="true">${body}</svg>`;

/** The icon for a call. */
export function signSvg(sign: Sign): string {
  switch (sign.kind) {
    case 'corner':
      return svg(cornerBody(sign));
    case 'animals':
      return svg(ANIMALS[sign.animal ?? 'zebra']);
    case 'rocks':
    case 'branch':
      return svg(mirror(sign.side, SIDE_ICONS[sign.kind]));
    default:
      return svg(ICONS[sign.kind]);
  }
}

const ANIMAL_NAMES: Record<'zebra' | Species, string> = { zebra: 'Zebra', giraffe: 'Giraffe', warthog: 'Warthogs', ostrich: 'Ostrich', flamingo: 'Flamingos' };
const HAZARD_NAMES: Record<Exclude<Sign['kind'], 'corner' | 'animals'>, string> = {
  crest: 'Crest',
  water: 'Water',
  bridge: 'Narrow bridge',
  rocks: 'Rocks',
  branch: 'Branch',
  sand: 'Sand',
  mud: 'Mud',
  washout: 'Washout',
  grid: 'Cattle grid',
};

/** The name on a hazard's card. Nothing for a corner: its number says it. */
export function hazardName(sign: Sign): string {
  if (sign.kind === 'corner') return '';
  return sign.kind === 'animals' ? ANIMAL_NAMES[sign.animal ?? 'zebra'] : HAZARD_NAMES[sign.kind];
}

/** The chips under a call: how a corner goes on, or what to do about a hazard. */
export function modifiers(sign: Sign): string[] {
  switch (sign.kind) {
    case 'corner':
      return sign.hairpin ? ['handbrake'] : sign.change ? [sign.change] : [];
    case 'rocks':
    case 'branch':
      return [`keep ${sign.side === 'Right' ? 'left' : 'right'}`];
    case 'crest':
      return ['keep flat'];
    case 'mud':
    case 'sand':
      return ['slippery'];
    default:
      return [];
  }
}

/** A red badge of one to three exclamation marks for the care a call asks. Nothing for a call that needs none. */
export function cautionBadge(level: Caution): string {
  return level ? `<i class="care">${'!'.repeat(level)}</i>` : '';
}

/** The card for one call. */
export function callHtml(note: Pick<Note, 'sign'>): string {
  const { sign } = note;
  const chips = modifiers(sign);
  const mods = chips.length ? `<span class="mods">${chips.map((chip) => `<i>${chip}</i>`).join('')}</span>` : '';
  const title =
    sign.kind !== 'corner' ? `<b class="word">${hazardName(sign)}</b>` : sign.hairpin ? '<b class="word">Hairpin</b>' : `<b class="num">${Math.min(6, Math.max(1, Math.round(sign.grade)))}</b>`;
  return `<div class="note ${sign.kind === 'corner' ? 'bend' : 'warn'} ${tone(sign)}">${signSvg(sign)}${title}${mods}${cautionBadge(sign.caution)}</div>`;
}

/** The word or distance between two calls on the screen. */
export function linkHtml(link: Link): string {
  return `<span class="link">${typeof link === 'number' ? `${link}<small>m</small>` : link}</span>`;
}

/** The card for a call the co-driver makes off the notes: a word and an icon. */
export function shoutHtml(icon: string, word: string): string {
  return `<div class="note warn">${svg(icon)}<b class="word">${word}</b></div>`;
}

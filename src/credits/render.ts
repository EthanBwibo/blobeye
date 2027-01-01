/**
 * The credits page (`credits.html`), built from the records kept beside the assets: `public/car/LICENSE.txt`,
 * `public/xray/CREDITS.md`, `public/env/CREDITS.md` and `public/sound/CREDITS.md`. Each credit is shown in the
 * words its record has, so the page cannot drift from them; only the grouping is the page's own.
 */

/** The records, as their files hold them. */
export interface Sources {
  car: string;
  xray: string;
  env: string;
  sound: string;
}

/** One group of credits on the page: a title for its strip and its body, as HTML. */
export interface Group {
  id: string;
  title: string;
  html: string;
}

type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'para'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/\s\|\s/)
    .map((cell) => cell.trim());

/** The Markdown the records use: headings, paragraphs, one-level lists and tables. */
export function parse(markdown: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const endPara = () => {
    if (para.length) blocks.push({ kind: 'para', text: para.join(' ') });
    para = [];
  };
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    const last = blocks[blocks.length - 1];
    const heading = /^(#+)\s+(.*)$/.exec(line);
    if (!line) endPara();
    else if (heading) {
      endPara();
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2] });
    } else if (line.startsWith('- ')) {
      endPara();
      if (last?.kind === 'list') last.items.push(line.slice(2));
      else blocks.push({ kind: 'list', items: [line.slice(2)] });
    } else if (line.startsWith('|')) {
      endPara();
      if (/^\|[\s|:-]+\|$/.test(line)) continue;
      if (last?.kind === 'table') last.rows.push(cells(line));
      else blocks.push({ kind: 'table', head: cells(line), rows: [] });
    } else para.push(line);
  }
  endPara();
  return blocks;
}

/** The plain-text licence beside the car: paragraphs split by blank lines. */
const parseText = (text: string): Block[] =>
  text
    .split(/\r?\n\s*\r?\n/)
    .map((para) => para.split(/\r?\n/).map((line) => line.trim()).join(' ').trim())
    .filter(Boolean)
    .map((text) => ({ kind: 'para', text }));

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const link = (href: string, text: string): string => `<a href="${escape(href).replace(/"/g, '&quot;')}" target="_blank" rel="noopener">${text}</a>`;

/** One line of a record as HTML: `code`, [links](…) and bare addresses made links, everything else escaped. */
export function inline(text: string): string {
  let html = '';
  let at = 0;
  for (const match of text.matchAll(/`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|https?:\/\/[^\s)]+/g)) {
    html += escape(text.slice(at, match.index));
    let [whole, code, label, href] = match;
    let after = '';
    if (code !== undefined) html += `<code>${escape(code)}</code>`;
    else if (label !== undefined) html += link(href, escape(label));
    else {
      // A bare address ends before the punctuation that follows it in the sentence.
      after = /[.,;:]+$/.exec(whole)?.[0] ?? '';
      whole = whole.slice(0, whole.length - after.length);
      html += link(whole, escape(whole));
    }
    html += escape(after);
    at = match.index + match[0].length;
  }
  return html + escape(text.slice(at));
}

const render = (blocks: Block[]): string =>
  blocks
    .map((block) => {
      switch (block.kind) {
        case 'heading':
          return `<h3>${inline(block.text)}</h3>`;
        case 'para':
          return `<p>${inline(block.text)}</p>`;
        case 'list':
          return `<ul>${block.items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`;
        case 'table':
          return `<div class="scroll"><table><thead><tr>${block.head.map((cell) => `<th scope="col">${inline(cell)}</th>`).join('')}</tr></thead><tbody>${block.rows
            .map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div>`;
      }
    })
    .join('');

/** A record without its title, which the group's strip replaces. */
const body = (markdown: string): Block[] => parse(markdown).filter((block) => !(block.kind === 'heading' && block.level === 1));

/** The file a credit is for: the `name` a list item starts with, or a table row's first cell. */
const fileOf = (text: string): string => /^`([^`]+)`/.exec(text)?.[1] ?? '';

type StageGroup = 'scenery' | 'animals' | 'furniture' | 'ground';
/** Which of the stage's groups a file of `public/env/` belongs to, by its name. */
export function stageGroup(file: string): StageGroup {
  if (file.startsWith('animal-')) return 'animals';
  if (file.startsWith('prop-')) return 'furniture';
  if (file.startsWith('ground/') || file.startsWith('sky/')) return 'ground';
  return 'scenery';
}

/**
 * The Safari stage's record, split into the page's groups. Every credit goes to exactly one; the notes that
 * belong with a kind of credit go with it (Poly Haven's licence with each CC0 table, the drawn-in-code line with
 * the race furniture).
 */
function stage(markdown: string): Record<StageGroup, Block[]> {
  const blocks = parse(markdown);
  const groups: Record<StageGroup, Block[]> = { scenery: [], animals: [], furniture: [], ground: [] };
  const firstHeading = blocks.findIndex((block) => block.kind === 'heading' && block.level === 2);
  const intro = blocks.slice(0, firstHeading).filter((block) => block.kind === 'para');
  let licence = '';
  const notes: Extract<Block, { kind: 'para' }>[] = [];
  for (const block of blocks.slice(firstHeading)) {
    if (block.kind === 'heading') licence = block.text;
    else if (block.kind === 'para') notes.push(block);
    else if (block.kind === 'list') {
      for (const item of block.items) {
        const group = groups[stageGroup(fileOf(item))];
        const list = group.find((b): b is Extract<Block, { kind: 'list' }> => b.kind === 'list');
        if (list) list.items.push(item);
        else group.push({ kind: 'heading', level: 2, text: licence }, { kind: 'list', items: [item] });
      }
    } else {
      for (const row of block.rows) {
        const group = groups[stageGroup(fileOf(row[0]))];
        const table = group.find((b): b is Extract<Block, { kind: 'table' }> => b.kind === 'table');
        if (table) table.rows.push(row);
        else group.push({ kind: 'heading', level: 2, text: licence }, ...notes.filter((note) => /Poly Haven/.test(note.text)), { kind: 'table', head: block.head, rows: [row] });
      }
    }
  }
  groups.scenery.unshift(...intro);
  groups.furniture.push(...notes.filter((note) => /drawn in code/.test(note.text)));
  return groups;
}

/** What the site carries that has no record file of its own, in the README's words. */
const SITE = `- Studio lighting on the sheets: [Studio Small 08](https://polyhaven.com/a/studio_small_08) by Sergej Majboroda, from Poly Haven, CC0 (\`public/hdri/\`).`;
const TYPE = `- Barlow, Barlow Condensed and IBM Plex Mono, under the [SIL Open Font License 1.1](https://openfontlicense.org), served from the site through the \`@fontsource\` packages.`;
const OWN = `- The engine is drawn in code.
- The favicon, touch icon, share image, screenshots and demo clips are this project's own, under the same MIT licence as the code ([LICENSE](https://github.com/EthanBwibo/blobeye/blob/main/LICENSE)).
- No official logos or brand artwork. The share card's number plate carries a made-up word.

Subaru, Impreza, WRX and STI are trademarks of Subaru Corporation. This is an unofficial fan project, not affiliated with or endorsed by Subaru.`;

/** Every group on the page, in its order, each as HTML. */
export function creditGroups(sources: Sources): Group[] {
  const stageGroups = stage(sources.env);
  return [
    { id: 'car', title: 'The car', html: render(parseText(sources.car)) },
    { id: 'sound', title: 'Engine and stage sound', html: render(body(sources.sound)) },
    { id: 'xray', title: 'X-ray parts', html: render(body(sources.xray)) },
    { id: 'scenery', title: 'Scenery models', html: render(stageGroups.scenery) },
    { id: 'animals', title: 'Animals', html: render(stageGroups.animals) },
    { id: 'furniture', title: 'Race furniture', html: render(stageGroups.furniture) },
    { id: 'ground', title: 'Ground textures, skies and light', html: render([...stageGroups.ground, ...parse(SITE)]) },
    { id: 'type', title: 'Type', html: render(parse(TYPE)) },
    { id: 'own', title: 'Made here', html: render(parse(OWN)) },
  ];
}

/** The groups as the page's panels, each with its strip. */
export const creditPanels = (groups: Group[]): string =>
  groups
    .map(
      (group, i) =>
        `<section class="panel" id="${group.id}" aria-labelledby="${group.id}-title"><div class="strip"><span>Credits · ${i + 1} of ${groups.length}</span><span id="${group.id}-title">${escape(group.title)}</span></div><div class="body record">${group.html}</div></section>`,
    )
    .join('');

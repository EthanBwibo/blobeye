import { describe, expect, it } from 'vitest';
import car from '../../public/car/LICENSE.txt?raw';
import xray from '../../public/xray/CREDITS.md?raw';
import env from '../../public/env/CREDITS.md?raw';
import sound from '../../public/sound/CREDITS.md?raw';
import readme from '../../README.md?raw';
import site from '../../index.html?raw';
import { creditGroups, creditPanels, inline, stageGroup } from './render';

const sources = { car, xray, env, sound };
const page = creditPanels(creditGroups(sources));
const groups = Object.fromEntries(creditGroups(sources).map((group) => [group.id, group.html]));

/** What a reader sees: the page's text without its tags, entities read back. */
const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
/** A record's line as a reader sees it: Markdown's marks taken out. */
const plain = (markdown: string): string => markdown.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/`/g, '').replace(/\s+/g, ' ');
const links = (html: string): Set<string> => new Set([...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replace(/&amp;/g, '&')));
const addresses = (record: string): string[] => [...record.matchAll(/https?:\/\/[^\s)\]]+/g)].map((match) => match[0].replace(/[.,;:]+$/, ''));

describe('the credits page', () => {
  it('links every address each record gives', () => {
    const onPage = links(page);
    for (const record of [car, xray, env, sound]) for (const address of addresses(record)) expect(onPage, address).toContain(address);
  });

  it('carries every credit line of each record word for word', () => {
    const seen = text(page);
    const lines = [xray, env, sound].flatMap((record) => record.split(/\r?\n/).filter((line) => line.startsWith('- ') || /^\| `/.test(line)));
    expect(lines.length).toBeGreaterThan(30);
    for (const line of lines.filter((line) => line.startsWith('- '))) expect(seen).toContain(plain(line.slice(2)));
    for (const line of lines.filter((line) => line.startsWith('|'))) for (const cell of line.split(' | ').map((cell) => plain(cell.replace(/^\|\s*|\s*\|$/g, '')))) expect(seen).toContain(cell);
    expect(seen).toContain(car.split(/\r?\n\s*\r?\n/)[1].split(/\s+/).join(' '));
  });

  it('puts each of the stage\'s credits in its own group, once', () => {
    const files = [...env.matchAll(/^(?:- |\| )`([^`]+)`/gm)].map((match) => match[1]);
    expect(files.length).toBe(24);
    for (const file of files) {
      const homes = Object.entries(groups).filter(([, html]) => html.includes(`<code>${file}</code>`)).map(([id]) => id);
      expect(homes, file).toEqual([stageGroup(file)]);
    }
    expect(text(groups.animals)).toContain('This work is based on "Zebra"');
    expect(text(groups.furniture)).toContain('Kemal Çolak');
    expect(text(groups.ground)).toContain('Qwantani Noon (Pure Sky)');
    expect(text(groups.scenery)).toContain('Umbrella Thorn Savannah Acacia');
  });

  it('credits everything the README credits', () => {
    const onPage = links(page);
    const credits = readme.slice(readme.indexOf('### Credits and other licences'));
    // Every asset, author and licence it links; a site's front page alone credits nothing.
    const credited = addresses(credits).filter((address) => /sketchfab|freesound|polyhaven|creativecommons/.test(address) && new URL(address).pathname.length > 1);
    expect(credited.length).toBeGreaterThan(40);
    for (const address of credited) expect(onPage, address).toContain(address);
    for (const font of ['Barlow', 'Barlow Condensed', 'IBM Plex Mono', 'SIL Open Font License 1.1']) expect(text(page)).toContain(font);
  });

  it('is linked from the site, with the author\'s links, and the sheets carry no credit lines of their own', () => {
    expect(site).toContain('href="./credits.html"');
    for (const address of ['https://ethan-bwibo.vercel.app/', 'https://github.com/EthanBwibo', 'https://www.linkedin.com/in/ethan-bwibo/']) expect(site).toContain(`href="${address}" target="_blank" rel="noopener"`);
    expect(site).not.toMatch(/sketchfab\.com|freesound\.org/);
    expect(site).toContain('Unofficial fan project');
  });
});

describe('a record line', () => {
  it('links bare addresses without the punctuation after them', () => {
    expect(inline('by Mac CGI (https://sketchfab.com/MACCGI), licensed')).toBe('by Mac CGI (<a href="https://sketchfab.com/MACCGI" target="_blank" rel="noopener">https://sketchfab.com/MACCGI</a>), licensed');
    expect(inline('ask https://freesound.org/people/klankbeeld/, and')).toContain('href="https://freesound.org/people/klankbeeld/"');
  });

  it('escapes what is not a mark', () => {
    expect(inline('"Rigged & Animated" <b>')).toBe('"Rigged &amp; Animated" &lt;b&gt;');
    expect(inline('`sky/dawn.hdr`')).toBe('<code>sky/dawn.hdr</code>');
  });
});

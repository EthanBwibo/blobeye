#!/usr/bin/env node
/**
 * What the stage's draw calls are: runs `?bench=<stage>&light=<light>` on the development server in a
 * headless Chrome, and every few seconds of the run asks the world to draw its view again and count each
 * draw by what was drawn (`census` in src/game/world.ts). Prints the mean over the samples, by kind and by
 * owner (stage, surround, car, ghost, cockpit, animal), as Markdown. Nothing is kept.
 *
 *   node scripts/census.mjs [--case naivasha:dusk] [--size 1366x768] [--every 4]
 */
import { parseArgs } from 'node:util';
import { fail, graphicsCard, openChrome, serve, sleep } from './chrome.mjs';

const { values: opts } = parseArgs({
  options: {
    case: { type: 'string', default: 'naivasha:dusk' },
    size: { type: 'string', default: '1366x768' },
    every: { type: 'string', default: '4' },
  },
});
const [stage, light = 'dusk'] = opts.case.split(':');
const [width, height] = opts.size.split('x').map(Number);
const every = Number(opts.every) * 1000;

const site = await serve({ dev: true });
const chrome = await openChrome(width, height);
try {
  const card = await graphicsCard(chrome.evaluate);
  await chrome.page.send('Page.navigate', { url: `${site.origin}/?bench=${encodeURIComponent(stage)}&light=${light}` });
  /** Each sample: the stage's clock as the screen shows it, and the census then. */
  const samples = [];
  for (const end = Date.now() + 300_000; ; await sleep(every)) {
    if (Date.now() > end) fail('The run did not finish in 300 s');
    const taken = await chrome.evaluate(`(() => {
      if (window.__bench || typeof window.__census !== 'function') return { done: Boolean(window.__bench) };
      const clock = document.querySelector('#rally [data-time]')?.textContent ?? '';
      return { clock, rows: window.__census() };
    })()`);
    if (taken.done) break;
    // Only while the clock runs: the count before it is not the run.
    if (taken.rows && taken.clock !== '0:00.00') samples.push(taken);
  }
  if (!samples.length) fail('No samples were taken during the run');

  const kinds = new Map();
  for (const { rows } of samples) {
    for (const row of rows) {
      const kind = kinds.get(row.what) ?? { what: row.what, calls: 0, triangles: 0, shown: 0 };
      kind.calls += row.calls / samples.length;
      kind.triangles += row.triangles / samples.length;
      kind.shown += row.shown / samples.length;
      kinds.set(row.what, kind);
    }
  }
  const totals = samples.map(({ rows }) => rows.reduce((sum, row) => sum + row.calls, 0)).sort((a, b) => a - b);
  const owners = new Map();
  for (const kind of kinds.values()) {
    const owner = kind.what.split(' · ')[0];
    const sum = owners.get(owner) ?? { calls: 0, triangles: 0, shown: 0 };
    owners.set(owner, { calls: sum.calls + kind.calls, triangles: sum.triangles + kind.triangles, shown: sum.shown + kind.shown });
  }
  const n = (x) => (x >= 10 ? Math.round(x) : x.toFixed(1));
  const k = (x) => (x >= 1000 ? `${(x / 1000).toFixed(1)}k` : String(Math.round(x)));
  console.log(`${stage} at ${light}, ${opts.size}, on ${card}: ${samples.length} samples from ${samples[0].clock} to ${samples.at(-1).clock} on the stage's clock.`);
  console.log(`Draw calls a frame: median ${totals[totals.length >> 1]}, from ${totals[0]} to ${totals.at(-1)}.\n`);
  console.log('| owner | calls | shown | triangles |\n| --- | --- | --- | --- |');
  for (const [owner, sum] of [...owners].sort((a, b) => b[1].calls - a[1].calls)) console.log(`| ${owner} | ${n(sum.calls)} | ${n(sum.shown)} | ${k(sum.triangles)} |`);
  console.log('\n| owner · material · object | calls | shown | triangles |\n| --- | --- | --- | --- |');
  for (const kind of [...kinds.values()].sort((a, b) => b.calls - a.calls || b.shown - a.shown)) {
    if (kind.calls < 0.05 && kind.shown < 0.05) continue;
    console.log(`| ${kind.what} | ${n(kind.calls)} | ${n(kind.shown)} | ${k(kind.triangles)} |`);
  }
} finally {
  chrome.close();
  site.stop();
}

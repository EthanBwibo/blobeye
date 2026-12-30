#!/usr/bin/env node
/**
 * Times the Safari stage in Chrome on this machine's graphics card: builds the site, serves it, opens
 * `?bench=<stage>&light=<light>` (src/game/bench.ts) in a headless Chrome on its own profile, waits for the
 * scripted driver to finish, and prints and keeps what each run came to. How to read it: docs/perf/README.md.
 *
 *   node scripts/bench.mjs [--no-build] [--runs 3] [--label baseline-v1] [--size 1366x768]
 *                          [--case naivasha:dusk --case naivasha:night]
 *
 * The cases take turns (A, B, A, B...), so drift and warming up favour neither. It stops with an error if
 * Chrome drew in software, if a run sent a time or kept anything on the device, or if a run did not finish.
 * Node 22 or later (it talks to Chrome over Node's own WebSocket). On Windows only, as it stands: CHROME
 * names the browser if it is not in the usual place.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { cpus, release, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Headless, on the graphics card through Direct3D 11, with nothing holding the frame rate to the screen's. */
const GPU_FLAGS = ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
/** What WebGL calls a renderer that draws on the CPU. A frame rate from one of these says nothing about the graphics card. */
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;
/** Longest a run may take, from loading the page to the finish, in seconds. */
const PATIENCE = 300;

const { values: opts } = parseArgs({
  options: {
    'no-build': { type: 'boolean', default: false },
    runs: { type: 'string', default: '3' },
    label: { type: 'string', default: 'baseline-v1' },
    size: { type: 'string', default: '1366x768' },
    case: { type: 'string', multiple: true, default: ['naivasha:dusk', 'naivasha:night'] },
  },
});
const runs = Number(opts.runs);
const [width, height] = opts.size.split('x').map(Number);
if (!(runs >= 1) || !(width > 0) || !(height > 0)) throw new Error('--runs takes a number, --size a size such as 1366x768');
const cases = opts.case.map((each) => {
  const [stage, light = 'dusk'] = each.split(':');
  return { stage, light };
});

const fail = (why) => {
  throw new Error(why);
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const freePort = () =>
  new Promise((done, failed) => {
    const server = createServer();
    server.on('error', failed);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });
/** Ask `url` until it answers, and return the answer. */
async function reach(url, seconds = 30) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) {
    try {
      const answer = await fetch(url);
      if (answer.ok) return answer;
    } catch {
      /* not up yet */
    }
  }
  fail(`Nothing answered at ${url}`);
}

/** Chrome's DevTools protocol over one WebSocket: send a command and wait for its answer, or listen for events. */
function devtools(url) {
  const socket = new WebSocket(url);
  const waiting = new Map();
  const listeners = [];
  let next = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const asked = waiting.get(message.id);
    if (asked) {
      waiting.delete(message.id);
      if (message.error) asked.failed(new Error(`${asked.method}: ${message.error.message}`));
      else asked.done(message.result);
    } else for (const listen of listeners) listen(message);
  });
  const send = (method, params = {}) =>
    new Promise((done, failed) => {
      const id = ++next;
      waiting.set(id, { method, done, failed });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return new Promise((done, failed) => {
    socket.addEventListener('open', () => done({ send, on: (listen) => listeners.push(listen), close: () => socket.close() }));
    socket.addEventListener('error', () => failed(new Error(`Could not reach Chrome at ${url}`)));
  });
}

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const spread = (list) => ({ median: Number(median(list).toFixed(2)), min: Math.min(...list), max: Math.max(...list) });

if (!opts['no-build']) {
  const built = spawnSync('npm run build', { cwd: ROOT, stdio: 'inherit', shell: true });
  if (built.status !== 0) fail('The build failed');
}

/** What to undo at the end, last first: whatever happens, Chrome and the server go and the profile is deleted. */
const cleanUp = [];
try {
  const sitePort = await freePort();
  const site = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(sitePort), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  cleanUp.push(() => site.kill());
  const origin = `http://127.0.0.1:${sitePort}`;
  await reach(origin);

  const profile = mkdtempSync(join(tmpdir(), 'blobeye-bench-'));
  const debugPort = await freePort();
  const chromeArgs = [...GPU_FLAGS, `--window-size=${width},${height}`, '--no-first-run', '--no-default-browser-check', '--mute-audio'];
  const chrome = spawn(CHROME, [...chromeArgs, `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, 'about:blank'], { stdio: 'ignore' });
  cleanUp.push(() => rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }));
  cleanUp.push(() => spawnSync('taskkill', ['/pid', String(chrome.pid), '/t', '/f'], { stdio: 'ignore' }));
  const version = await (await reach(`http://127.0.0.1:${debugPort}/json/version`)).json();
  const pages = await (await reach(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const page = await devtools(pages.find((target) => target.type === 'page').webSocketDebuggerUrl);
  cleanUp.push(() => page.close());

  // Anything that goes wrong on the page, and any time sent to the shared board, fails the run.
  const trouble = [];
  page.on(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') trouble.push(`The page threw: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
    if (method === 'Network.requestWillBeSent' && params.request.method === 'POST' && params.request.url.includes('/rally_times')) trouble.push(`A time was sent: ${params.request.url}`);
  });
  await page.send('Runtime.enable');
  await page.send('Network.enable');
  await page.send('Page.enable');
  // A headless window keeps some of its size for a browser frame it does not draw: the page is given the size asked for.
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const evaluate = async (expression) => (await page.send('Runtime.evaluate', { expression, returnByValue: true })).result.value;

  // Before spending minutes on runs: which renderer WebGL gets here. Each run says again which it drew with.
  const card = await evaluate(`(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'no WebGL 2';
  })()`);
  if (SOFTWARE.test(card) || card === 'no WebGL 2') fail(`Chrome draws in software here (${card}): that would measure the CPU, not the graphics card. Try other flags in GPU_FLAGS.`);
  console.log(`Chrome ${version.Browser} on ${card}`);
  console.log(`${opts.size}, ${runs} run(s) of ${cases.map((c) => `${c.stage} at ${c.light}`).join(' and ')}, taking turns`);
  const results = [];
  for (let run = 1; run <= runs; run++) {
    for (const { stage, light } of cases) {
      await page.send('Page.navigate', { url: `${origin}/?bench=${encodeURIComponent(stage)}&light=${light}` });
      let result = null;
      for (const end = Date.now() + PATIENCE * 1000; !result && !trouble.length; await sleep(1000)) {
        if (Date.now() > end) fail(`${stage} at ${light} did not finish in ${PATIENCE} s`);
        result = JSON.parse((await evaluate('JSON.stringify(window.__bench ?? null)')) ?? 'null');
      }
      if (trouble.length) fail(trouble.join('\n'));
      if (SOFTWARE.test(result.renderer)) fail(`Chrome drew in software (${result.renderer}): that measures the CPU, not the graphics card`);
      if (result.stage !== stage || result.light !== light) fail(`Asked for ${stage} at ${light}, got ${result.stage} at ${result.light}`);
      if (result.viewport !== opts.size) fail(`Asked for a page of ${opts.size}, got ${result.viewport}`);
      const kept = JSON.parse(await evaluate('JSON.stringify(Object.keys(localStorage))')).filter((key) => /^blobeye\.rally\.(top|run|ghost)/.test(key));
      if (kept.length) fail(`The run kept ${kept.join(', ')} on the device`);
      results.push({ run, ...result });
      console.log(`  ${run}. ${stage} ${light}: ${result.fps} fps, p95 ${result.p95} ms, ${result.frames} frames over ${result.seconds} s (stage clock ${result.time} s with ${result.penalty} s of penalties), slowest ${result.worst} ms at ${result.worstAt} s`);
    }
  }

  const summary = cases.map(({ stage, light }) => {
    const mine = results.filter((r) => r.stage === stage && r.light === light);
    const of = (key) => spread(mine.map((r) => r[key]));
    const first = mine[0];
    return { stage, light, runs: mine.length, fps: of('fps'), p50: of('p50'), p95: of('p95'), p99: of('p99'), worst: of('worst'), calls: of('calls'), mostCalls: of('mostCalls'), triangles: of('triangles'), time: of('time'), size: `${first.width}x${first.height}`, viewport: first.viewport, pixelRatio: first.pixelRatio };
  });
  const renderers = [...new Set(results.map((r) => r.renderer))];

  console.log(`\n${renderers.join('; ')}`);
  const rows = [['case', 'runs', 'fps median (range)', 'p95 ms median (range)', 'p99 ms', 'worst ms', 'calls', 'triangles', 'drawn at']];
  for (const s of summary) {
    rows.push([`${s.stage} ${s.light}`, String(s.runs), `${s.fps.median} (${s.fps.min}-${s.fps.max})`, `${s.p95.median} (${s.p95.min}-${s.p95.max})`, String(s.p99.median), String(s.worst.median), String(s.calls.median), String(s.triangles.median), s.size]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  for (const row of rows) console.log(row.map((cell, i) => cell.padEnd(widths[i])).join('  '));

  const git = (...args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const commit = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--untracked-files=no') ? ' with changes not committed' : '');
  const out = join(ROOT, 'docs/perf', `${opts.label}.json`);
  mkdirSync(dirname(out), { recursive: true });
  const record = { label: opts.label, date: new Date().toISOString(), commit, machine: { cpu: cpus()[0]?.model.trim(), os: `Windows ${release()}`, chrome: version.Browser }, chromeFlags: chromeArgs, size: opts.size, renderer: renderers, summary, runs: results };
  writeFileSync(out, JSON.stringify(record, null, 2) + '\n');
  console.log(`\nKept in ${out}`);
} finally {
  for (const step of cleanUp.reverse()) {
    try {
      step();
    } catch {
      /* the rest still go */
    }
  }
}

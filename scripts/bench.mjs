#!/usr/bin/env node
/**
 * Times the Safari stage in Chrome on this machine's graphics card: builds the site, serves it, opens
 * `?bench=<stage>&light=<light>` (src/game/bench.ts) in a headless Chrome on its own profile, waits for the
 * scripted driver to finish, and prints and keeps what each run came to. How to read it: docs/perf/README.md.
 *
 *   node scripts/bench.mjs [--no-build] [--runs 3] [--label baseline-v1] [--size 1366x768]
 *                          [--case naivasha:dusk --case naivasha:night] [--quality standard]
 *                          [--against v2] [--fresh]
 *
 * `--against <git ref>` also builds that commit, in a worktree of its own, and times it in turns with this
 * one. `--fresh` opens a new Chrome on a new profile for every run, so each is a visitor's first.
 *
 * The cases and the builds take turns (A, B, A, B...), so drift and warming up favour neither. It stops with an error if
 * Chrome drew in software, if a run sent a time or kept anything on the device, or if a run did not finish.
 * Node 22 or later (it talks to Chrome over Node's own WebSocket). On Windows only, as it stands: CHROME
 * names the browser if it is not in the usual place.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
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
    // The level to draw at (?quality); left out, the device's own, which a fresh profile here leaves at Auto.
    quality: { type: 'string' },
    against: { type: 'string' },
    fresh: { type: 'boolean', default: false },
  },
});
const runs = Number(opts.runs);
const [width, height] = opts.size.split('x').map(Number);
if (!(runs >= 1) || !(width > 0) || !(height > 0)) throw new Error('--runs takes a number, --size a size such as 1366x768');
if (opts.quality !== undefined && !['lite', 'standard', 'high'].includes(opts.quality)) throw new Error('--quality takes lite, standard or high');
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
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' }).stdout.trim();
const commitOf = (cwd) => git(cwd, 'rev-parse', '--short', 'HEAD') + (git(cwd, 'status', '--porcelain', '--untracked-files=no') ? ' with changes not committed' : '');

/** What to undo at the end, last first: whatever happens, Chrome, the servers and the worktree go and the profiles are deleted. */
const cleanUp = [];
try {
  /** The builds to time: this one, and the one it is set against. */
  const builds = [{ name: 'this', dist: join(ROOT, 'dist'), commit: commitOf(ROOT) }];
  if (opts.against) {
    const tree = mkdtempSync(join(tmpdir(), 'blobeye-against-'));
    // It borrows this checkout's packages through a link, which goes first, so nothing is deleted through it.
    // If the link cannot be taken away, the worktree stays.
    const packages = join(tree, 'node_modules');
    let linked = false;
    cleanUp.push(() => {
      if (linked) unlinkSync(packages);
      spawnSync('git', ['worktree', 'remove', '--force', tree], { cwd: ROOT, stdio: 'ignore' });
      rmSync(tree, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    });
    if (spawnSync('git', ['worktree', 'add', '--detach', tree, opts.against], { cwd: ROOT, stdio: 'inherit' }).status !== 0) fail(`Could not check out ${opts.against}`);
    symlinkSync(join(ROOT, 'node_modules'), packages, 'junction');
    linked = true;
    const dist = join(tree, 'dist');
    if (spawnSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', dist], { cwd: tree, stdio: 'inherit' }).status !== 0) fail(`${opts.against} did not build`);
    builds.push({ name: opts.against, dist, commit: commitOf(tree) });
  }
  for (const build of builds) {
    const port = await freePort();
    const site = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', build.dist, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
    cleanUp.push(() => site.kill());
    build.origin = `http://127.0.0.1:${port}`;
    await reach(build.origin);
  }

  /** A headless Chrome on a profile of its own, and its one page. */
  const openChrome = async () => {
    const profile = mkdtempSync(join(tmpdir(), 'blobeye-bench-'));
    const debugPort = await freePort();
    const chrome = spawn(CHROME, [...chromeArgs, `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, 'about:blank'], { stdio: 'ignore' });
    /** Last first: the page, Chrome, then its profile. */
    const shut = [() => rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }), () => spawnSync('taskkill', ['/pid', String(chrome.pid), '/t', '/f'], { stdio: 'ignore' })];
    const close = () => {
      if (cleanUp.includes(close)) cleanUp.splice(cleanUp.indexOf(close), 1);
      for (const step of shut.reverse()) {
        try {
          step();
        } catch {
          /* the rest still go */
        }
      }
    };
    cleanUp.push(close);
    const version = await (await reach(`http://127.0.0.1:${debugPort}/json/version`)).json();
    const pages = await (await reach(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const page = await devtools(pages.find((target) => target.type === 'page').webSocketDebuggerUrl);
    shut.push(() => page.close());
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
    return { version, page, trouble, evaluate, close };
  };
  const chromeArgs = [...GPU_FLAGS, `--window-size=${width},${height}`, '--no-first-run', '--no-default-browser-check', '--mute-audio'];
  let chrome = await openChrome();

  // Before spending minutes on runs: which renderer WebGL gets here. Each run says again which it drew with.
  const card = await chrome.evaluate(`(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'no WebGL 2';
  })()`);
  if (SOFTWARE.test(card) || card === 'no WebGL 2') fail(`Chrome draws in software here (${card}): that would measure the CPU, not the graphics card. Try other flags in GPU_FLAGS.`);
  const { version } = chrome;
  console.log(`Chrome ${version.Browser} on ${card}`);
  console.log(`${opts.size}, ${runs} run(s) of ${cases.map((c) => `${c.stage} at ${c.light}`).join(' and ')}${builds.length > 1 ? `, this build and ${opts.against}` : ''}, taking turns${opts.fresh ? ', each in a fresh Chrome' : ''}`);
  const results = [];
  for (let run = 1; run <= runs; run++) {
    for (const { stage, light } of cases) {
      // The builds swap places each run, so neither always goes first.
      for (const build of run % 2 ? builds : [...builds].reverse()) {
        if (opts.fresh && results.length) {
          chrome.close();
          chrome = await openChrome();
        }
        const { page, trouble, evaluate } = chrome;
        const quality = opts.quality ? `&quality=${opts.quality}` : '';
        await page.send('Page.navigate', { url: `${build.origin}/?bench=${encodeURIComponent(stage)}&light=${light}${quality}` });
        let result = null;
        for (const end = Date.now() + PATIENCE * 1000; !result && !trouble.length; await sleep(1000)) {
          if (Date.now() > end) fail(`${stage} at ${light} did not finish in ${PATIENCE} s`);
          result = JSON.parse((await evaluate('JSON.stringify(window.__bench ?? null)')) ?? 'null');
        }
        if (trouble.length) fail(trouble.join('\n'));
        if (SOFTWARE.test(result.renderer)) fail(`Chrome drew in software (${result.renderer}): that measures the CPU, not the graphics card`);
        if (result.stage !== stage || result.light !== light) fail(`Asked for ${stage} at ${light}, got ${result.stage} at ${result.light}`);
        if (result.viewport !== opts.size) fail(`Asked for a page of ${opts.size}, got ${result.viewport}`);
        if (opts.quality && result.quality !== undefined && result.quality !== opts.quality) fail(`Asked for ${opts.quality}, got ${result.quality}`);
        if (result.scale !== undefined && result.scale !== 1) fail(`The run was drawn at ${result.scale} of its level's size: the automatic resolution should be off`);
        const kept = JSON.parse(await evaluate('JSON.stringify(Object.keys(localStorage))')).filter((key) => /^blobeye\.rally\.(top|run|ghost)/.test(key));
        if (kept.length) fail(`The run kept ${kept.join(', ')} on the device`);
        results.push({ run, build: build.name, ...result });
        const who = builds.length > 1 ? `${build.name} ` : '';
        console.log(`  ${run}. ${who}${stage} ${light}: ${result.fps} fps, p95 ${result.p95} ms, ${result.calls} calls, ${result.frames} frames over ${result.seconds} s (stage clock ${result.time} s with ${result.penalty} s of penalties), slowest ${result.worst} ms at ${result.worstAt} s`);
      }
    }
  }

  const summary = builds.flatMap(({ name }) => cases.map(({ stage, light }) => {
    const mine = results.filter((r) => r.build === name && r.stage === stage && r.light === light);
    const of = (key) => spread(mine.map((r) => r[key]));
    const first = mine[0];
    return { build: name, stage, light, runs: mine.length, fps: of('fps'), p50: of('p50'), p95: of('p95'), p99: of('p99'), worst: of('worst'), calls: of('calls'), mostCalls: of('mostCalls'), triangles: of('triangles'), time: of('time'), size: `${first.width}x${first.height}`, quality: first.quality, viewport: first.viewport, pixelRatio: first.pixelRatio };
  }));
  const renderers = [...new Set(results.map((r) => r.renderer))];

  console.log(`\n${renderers.join('; ')}`);
  const rows = [['build', 'case', 'runs', 'fps median (range)', 'p95 ms median (range)', 'p99 ms', 'worst ms', 'calls', 'triangles', 'drawn at', 'quality']];
  for (const s of summary) {
    rows.push([s.build, `${s.stage} ${s.light}`, String(s.runs), `${s.fps.median} (${s.fps.min}-${s.fps.max})`, `${s.p95.median} (${s.p95.min}-${s.p95.max})`, String(s.p99.median), String(s.worst.median), String(s.calls.median), String(s.triangles.median), s.size, s.quality ?? '']);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  for (const row of rows) console.log(row.map((cell, i) => cell.padEnd(widths[i])).join('  '));

  const out = join(ROOT, 'docs/perf', `${opts.label}.json`);
  mkdirSync(dirname(out), { recursive: true });
  const record = { label: opts.label, date: new Date().toISOString(), commit: builds[0].commit, builds: builds.map(({ name, commit }) => ({ name, commit })), fresh: opts.fresh, machine: { cpu: cpus()[0]?.model.trim(), os: `Windows ${release()}`, chrome: version.Browser }, chromeFlags: chromeArgs, size: opts.size, renderer: renderers, summary, runs: results };
  writeFileSync(out, JSON.stringify(record, null, 2) + '\n');
  console.log(`\nKept in ${out}`);
} finally {
  for (const step of [...cleanUp].reverse()) {
    try {
      step();
    } catch {
      /* the rest still go */
    }
  }
}

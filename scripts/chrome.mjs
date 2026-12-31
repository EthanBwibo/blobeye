/**
 * A headless Chrome on this machine's graphics card, driven over its DevTools protocol, and the site served
 * to it: shared by `bench.mjs` and `census.mjs`. Node 22 or later (it talks to Chrome over Node's own
 * WebSocket). On Windows only, as it stands: CHROME names the browser if it is not in the usual place.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Headless, on the graphics card through Direct3D 11, with nothing holding the frame rate to the screen's. */
const GPU_FLAGS = ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
/** What WebGL calls a renderer that draws on the CPU. A frame rate from one of these says nothing about the graphics card. */
export const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

export const fail = (why) => {
  throw new Error(why);
};
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
/** Set by `usePorts`: the first of the ports to hand out, in order, instead of any free one. */
let nextPort = 0;
/** Serve and talk to Chrome on ports from `first` up, one after another, so a shared machine can keep each user to a range of its own. */
export const usePorts = (first) => {
  nextPort = first;
};
const tryPort = (port) =>
  new Promise((done, failed) => {
    const server = createServer();
    server.on('error', failed);
    server.listen(port, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });
async function freePort() {
  if (!nextPort) return tryPort(0);
  for (let tries = 0; tries < 20; tries++) {
    const port = nextPort++;
    try {
      return await tryPort(port);
    } catch {
      /* taken: the next one */
    }
  }
  fail(`No free port from ${nextPort - 20}`);
}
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

/**
 * Serve the site: `vite preview` of a built folder, or with `dev` the development server, which has the
 * tools only development has (`__census`). Returns its address and how to stop it.
 */
export async function serve({ dist = join(ROOT, 'dist'), dev = false } = {}) {
  const port = await freePort();
  const how = dev ? [] : ['preview', '--outDir', dist];
  const site = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), ...how, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  const origin = `http://127.0.0.1:${port}`;
  try {
    await reach(origin, 60);
  } catch (error) {
    site.kill();
    throw error;
  }
  return { origin, stop: () => site.kill() };
}

/** The flags a Chrome of `width` by `height` is started with, profile and port aside. */
export const chromeFlags = (width, height) => [...GPU_FLAGS, `--window-size=${width},${height}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required'];

/**
 * A headless Chrome on a new profile of its own, with its one page `width` by `height` at a pixel ratio of 1.
 * `close` stops it and deletes the profile.
 */
export async function openChrome(width, height) {
  const profile = mkdtempSync(join(tmpdir(), 'blobeye-chrome-'));
  const debugPort = await freePort();
  const chrome = spawn(CHROME, [...chromeFlags(width, height), `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, 'about:blank'], { stdio: 'ignore' });
  let page = null;
  const close = () => {
    for (const step of [() => page?.close(), () => spawnSync('taskkill', ['/pid', String(chrome.pid), '/t', '/f'], { stdio: 'ignore' }), () => rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })]) {
      try {
        step();
      } catch {
        /* the rest still go */
      }
    }
  };
  try {
    const version = await (await reach(`http://127.0.0.1:${debugPort}/json/version`)).json();
    const pages = await (await reach(`http://127.0.0.1:${debugPort}/json/list`)).json();
    page = await devtools(pages.find((target) => target.type === 'page').webSocketDebuggerUrl);
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    // A headless window keeps some of its size for a browser frame it does not draw: the page is given the size asked for.
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const evaluate = async (expression) => (await page.send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    return { version, page, evaluate, close };
  } catch (error) {
    close();
    throw error;
  }
}

/** Which renderer WebGL gets on this page: a software one here would measure the CPU, not the graphics card. */
export async function graphicsCard(evaluate) {
  const card = await evaluate(`(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'no WebGL 2';
  })()`);
  if (SOFTWARE.test(card) || card === 'no WebGL 2') fail(`Chrome draws in software here (${card}): that would measure the CPU, not the graphics card. Try other flags in GPU_FLAGS.`);
  return card;
}

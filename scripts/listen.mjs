#!/usr/bin/env node
/**
 * Checks that the built site makes sound: serves `dist` with `vite preview`, opens it in a headless Chrome
 * that lets a page start sound by itself, and listens to everything the page sends to the speakers through
 * an AnalyserNode slipped in before the page's own code runs. Nothing in the site is changed for this.
 *
 *   npm run build && node scripts/listen.mjs [--port 4321] [--page / --page "/?bench=naivasha"] [--dev]
 *
 * `--dev` listens to the development server instead of the build.
 *
 * For each page: on `/` it presses the dock's sound button, `?bench` presses it by itself. It then takes
 * the loudness (RMS) of what reaches the speakers every half second for a few seconds, and names the
 * AudioWorklet processors the page made. It fails if a page made none, or stayed silent.
 */
import { parseArgs } from 'node:util';
import { fail, openChrome, serve, sleep, usePorts } from './chrome.mjs';

const { values: opts } = parseArgs({
  options: {
    port: { type: 'string' },
    page: { type: 'string', multiple: true, default: ['/', '/?bench=naivasha'] },
    seconds: { type: 'string', default: '6' },
    dev: { type: 'boolean', default: false },
  },
});
if (opts.port !== undefined) usePorts(Number(opts.port));

/** Runs in the page before its own code: every connection to the speakers is also made to an analyser. */
const TAP = `(() => {
  const taps = (window.__taps = []);
  const made = (window.__processors = []);
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) {
      let tap = taps.find((t) => t.context === to.context);
      if (!tap) taps.push((tap = Object.assign(to.context.createAnalyser(), { fftSize: 2048 })));
      connect.call(this, tap);
    }
    return connect.call(this, to, ...rest);
  };
  const Worklet = window.AudioWorkletNode;
  if (Worklet) window.AudioWorkletNode = class extends Worklet {
    constructor(context, name, options) {
      super(context, name, options);
      made.push(name);
    }
  };
})()`;

const LOUDNESS = `(() => window.__taps.map((tap) => {
  const data = new Float32Array(tap.fftSize);
  tap.getFloatTimeDomainData(data);
  return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
}).reduce((a, b) => Math.max(a, b), 0))()`;

const site = await serve({ dev: opts.dev });
const chrome = await openChrome(1366, 768);
let failed = false;
try {
  const errors = [];
  chrome.page.on(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(params.type)) errors.push(params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await chrome.page.send('Page.addScriptToEvaluateOnNewDocument', { source: TAP });
  for (const path of opts.page) {
    errors.length = 0;
    await chrome.page.send('Page.navigate', { url: site.origin + path });
    await sleep(2500);
    if (!path.includes('bench')) await chrome.evaluate(`(document.getElementById('enterSound') ?? document.getElementById('sound')).click()`);
    const levels = [];
    for (let t = 0; t < Number(opts.seconds) * 2; t++) {
      await sleep(500);
      levels.push(Number((await chrome.evaluate(LOUDNESS)).toFixed(4)));
    }
    const processors = await chrome.evaluate('window.__processors');
    const state = await chrome.evaluate(`(window.__taps[0]?.context.state) ?? 'no audio'`);
    const loud = levels.filter((v) => v > 0.001).length;
    console.log(`${path}: context ${state}, processors [${processors.join(', ')}], loudness every 0.5 s: ${levels.join(' ')}`);
    for (const e of errors) console.log(`  console: ${e}`);
    if (!processors.length || loud < levels.length / 2) {
      console.log('  FAIL: no worklet, or mostly silent');
      failed = true;
    }
  }
} finally {
  chrome.close();
  site.stop();
}
if (failed) fail('The page made no sound');
console.log('Sound plays.');

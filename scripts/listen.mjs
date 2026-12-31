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
 * the loudness (RMS) of what reaches the speakers every half second for a few seconds, and of what each
 * AudioWorklet processor the page made puts out before the volumes. It fails if a page made none, or stayed silent.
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
      const tap = Object.assign(context.createAnalyser(), { fftSize: 2048 });
      connect.call(this, tap);
      made.push({ name, tap });
    }
  };
})()`;

/** The loudness (RMS) at the speakers, and of each processor's own output before the volumes. */
const LOUDNESS = `(() => {
  const rms = (tap) => {
    const data = new Float32Array(tap.fftSize);
    tap.getFloatTimeDomainData(data);
    return Number(Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length).toFixed(4));
  };
  return { out: Math.max(0, ...window.__taps.map(rms)), ...Object.fromEntries(window.__processors.map(({ name, tap }) => [name, rms(tap)])) };
})()`;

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
      levels.push(await chrome.evaluate(LOUDNESS));
    }
    const state = await chrome.evaluate(`(window.__taps[0]?.context.state) ?? 'no audio'`);
    const names = Object.keys(levels[0] ?? {}).filter((name) => name !== 'out');
    console.log(`${path}: context ${state}, processors [${names.join(', ')}], loudness every 0.5 s:`);
    for (const name of ['out', ...names]) console.log(`  ${name.padEnd(8)} ${levels.map((l) => l[name].toFixed(3)).join(' ')}`);
    for (const e of errors) console.log(`  console: ${e}`);
    const loud = levels.filter((l) => l.out > 0.001).length;
    if (!names.length || loud < levels.length / 2) {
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

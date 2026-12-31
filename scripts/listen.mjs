#!/usr/bin/env node
/**
 * Checks that the built site makes sound: serves `dist` with `vite preview`, opens it in a headless Chrome
 * that lets a page start sound by itself, and listens to everything the page sends to the speakers through
 * an AnalyserNode slipped in before the page's own code runs. Nothing in the site is changed for this.
 *
 *   npm run build && node scripts/listen.mjs [--port 4321] [--page / --page "/?bench=naivasha"] [--dev]
 *                                            [--seconds 6] [--record out.wav]
 *
 * `--dev` listens to the development server instead of the build. `--record` also keeps what reached the
 * speakers on the last page, from the moment the sound was turned on, as a 16-bit WAV.
 *
 * For each page: on `/` it presses the intro's "with sound", `?bench` turns the sound on by itself. It then
 * takes the loudness (RMS) of what reaches the speakers every half second for `--seconds`, and counts the
 * recordings the page started playing. It fails if a page played none, or stayed mostly silent. Each page
 * is also hidden and shown again, then muted and unmuted with the engine button: each time the audio thread
 * must sleep, and wake after.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fail, openChrome, serve, sleep, usePorts } from './chrome.mjs';

const { values: opts } = parseArgs({
  options: {
    port: { type: 'string' },
    page: { type: 'string', multiple: true, default: ['/', '/?bench=naivasha'] },
    seconds: { type: 'string', default: '6' },
    dev: { type: 'boolean', default: false },
    record: { type: 'string' },
  },
});
if (opts.port !== undefined) usePorts(Number(opts.port));

/**
 * Runs in the page before its own code: every connection to the speakers is also made to an analyser, and
 * to a recorder that keeps the samples while `__recording` is set. Every recording started is counted.
 */
const TAP = `(() => {
  const taps = (window.__taps = []);
  window.__started = 0;
  window.__recorded = [];
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) {
      let tap = taps.find((t) => t.context === to.context);
      if (!tap) {
        taps.push((tap = Object.assign(to.context.createAnalyser(), { fftSize: 2048 })));
        const keep = to.context.createScriptProcessor(4096, 2, 2);
        keep.onaudioprocess = (e) => {
          if (window.__recording) window.__recorded.push([0, 1].map((c) => Float32Array.from(e.inputBuffer.getChannelData(c))));
        };
        connect.call(tap, keep);
        connect.call(keep, to);
      }
      connect.call(this, tap);
    }
    return connect.call(this, to, ...rest);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.__started++;
    return start.apply(this, args);
  };
})()`;

/** The loudness (RMS) at the speakers, the audio thread's state and how many recordings have been started. */
const LOUDNESS = `(() => {
  const rms = (tap) => {
    const data = new Float32Array(tap.fftSize);
    tap.getFloatTimeDomainData(data);
    return Number(Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length).toFixed(4));
  };
  return { out: Math.max(0, ...window.__taps.map(rms)), state: window.__taps[0]?.context.state ?? 'no audio', started: window.__started };
})()`;

/** What was recorded, as 16-bit stereo, in base64 slices of about a megabyte. */
const TAKE = (from, count) => `(() => {
  const chunks = window.__recorded.slice(${from}, ${from} + ${count});
  const frames = chunks.reduce((n, [l]) => n + l.length, 0);
  const pcm = new Int16Array(frames * 2);
  let i = 0;
  for (const [l, r] of chunks) for (let k = 0; k < l.length; k++) {
    pcm[i++] = Math.max(-1, Math.min(1, l[k])) * 32767;
    pcm[i++] = Math.max(-1, Math.min(1, r[k])) * 32767;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let text = '';
  for (let k = 0; k < bytes.length; k += 0x8000) text += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
  return { pcm: btoa(text), rate: window.__taps[0].context.sampleRate, total: window.__recorded.length };
})()`;

function wav(pcm, rate) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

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
  for (const [n, path] of opts.page.entries()) {
    errors.length = 0;
    const recording = opts.record && n === opts.page.length - 1;
    await chrome.page.send('Page.navigate', { url: site.origin + path });
    if (path.includes('bench')) {
      if (recording) await chrome.evaluate('window.__recording = true');
      await sleep(2500);
    } else {
      await sleep(2500);
      if (recording) await chrome.evaluate('window.__recording = true');
      await chrome.evaluate(`(document.getElementById('enterSound') ?? document.getElementById('sound')).click()`);
    }
    const levels = [];
    for (let t = 0; t < Number(opts.seconds) * 2; t++) {
      await sleep(500);
      levels.push(await chrome.evaluate(LOUDNESS));
    }
    // Hidden, the audio thread sleeps; shown again, it wakes. A headless page cannot be hidden, so it is told it is.
    await chrome.evaluate('window.__recording = false');
    await chrome.evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))`);
    await sleep(600);
    const hidden = await chrome.evaluate(LOUDNESS);
    await chrome.evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))`);
    await sleep(600);
    const shown = await chrome.evaluate(LOUDNESS);
    await chrome.evaluate(`document.getElementById('sound').click()`);
    await sleep(800);
    const muted = await chrome.evaluate(LOUDNESS);
    await chrome.evaluate(`document.getElementById('sound').click()`);
    await sleep(800);
    const unmuted = await chrome.evaluate(LOUDNESS);
    const last = levels[levels.length - 1];
    console.log(`${path}: context ${last.state}, ${last.started} recordings started, loudness every 0.5 s:`);
    console.log(`  out ${levels.map((l) => l.out.toFixed(3)).join(' ')}`);
    console.log(`  hidden: context ${hidden.state}; shown again: context ${shown.state}, loudness ${shown.out.toFixed(3)}`);
    console.log(`  muted: context ${muted.state}; unmuted: context ${unmuted.state}, loudness ${unmuted.out.toFixed(3)}`);
    for (const e of errors) console.log(`  console: ${e}`);
    const loud = levels.filter((l) => l.out > 0.001).length;
    if (!last.started || loud < levels.length / 2) {
      console.log('  FAIL: no recordings played, or mostly silent');
      failed = true;
    }
    if (hidden.state !== 'suspended' || shown.state !== 'running') {
      console.log('  FAIL: the sound did not sleep while hidden, or did not come back');
      failed = true;
    }
    if (muted.state !== 'suspended' || unmuted.state !== 'running' || unmuted.out < 0.001) {
      console.log('  FAIL: the sound did not sleep while muted, or did not come back');
      failed = true;
    }
    if (recording) {
      const parts = [];
      let rate = 48000;
      for (let from = 0, total = Infinity; from < total; from += 64) {
        const take = await chrome.evaluate(TAKE(from, 64));
        parts.push(Buffer.from(take.pcm, 'base64'));
        ({ rate, total } = take);
      }
      const pcm = Buffer.concat(parts);
      writeFileSync(opts.record, wav(pcm, rate));
      console.log(`  kept ${(pcm.length / 4 / rate).toFixed(1)} s at ${rate} Hz in ${opts.record}`);
    }
  }
} finally {
  chrome.close();
  site.stop();
}
if (failed) fail('The page made no sound, or kept making it hidden or muted');
console.log('Sound plays, and sleeps with the tab and when muted.');

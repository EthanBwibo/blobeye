#!/usr/bin/env node
/**
 * Renders the engine's sound, as `src/audio/sound.ts` plays it, to a WAV, faster than real time and the same
 * every run but for the sound's own chance: the development server serves the page's code to a headless
 * Chrome, where an OfflineAudioContext stands in for the speakers and the revs are set 60 times a second.
 * The start is skipped: the loops play from the first moment. Beside the WAV, `<name>.starts.json` lists every
 * recording started: when, from where in it, and its length, in seconds.
 *
 *   node scripts/render-engine.mjs --out hold.wav [--hold 6000] [--seconds 10]
 *   node scripts/render-engine.mjs --out sweep.wav --sweep 1500,6800 [--seconds 10]
 *
 * `--hold` keeps the revs (the model's) at one speed with the throttle on; `--sweep` takes them from the
 * first to the second speed and back down again, at an even pace.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { openChrome, serve } from './chrome.mjs';

const { values: opts } = parseArgs({
  options: { out: { type: 'string' }, hold: { type: 'string' }, sweep: { type: 'string' }, seconds: { type: 'string', default: '10' } },
});
if (!opts.out) throw new Error('--out names the WAV to write');
const [from, to] = opts.sweep ? opts.sweep.split(',').map(Number) : [Number(opts.hold ?? 6000), Number(opts.hold ?? 6000)];
const RATE = 48000;

/** Runs in the page: builds the sound on an offline context, plays the revs, and returns 16-bit mono as base64. */
const RENDER = `(async () => {
  const seconds = ${Number(opts.seconds)};
  const ctx = new OfflineAudioContext(1, Math.round(seconds * ${RATE}), ${RATE});
  window.AudioContext = function () { return ctx; };
  const started = [];
  const errors = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0) {
    started.push({ when, offset, seconds: this.buffer.duration });
    return start.call(this, when, offset);
  };
  const { CarSound } = await import('/src/audio/sound.ts');
  const state = { mode: 'unequal', rpm: ${from}, throttle: true, running: true, crank: 0, road: null };
  const sound = new CarSound(state);
  sound.build();
  while (!sound.engine) await new Promise((done) => setTimeout(done, 20));
  sound.volume.gain.value = 0.8;
  sound.engine.run.gain.value = 1;
  const frames = Math.floor(seconds * 60);
  const revs = (t) => {
    const x = 1 - Math.abs(1 - (2 * t) / seconds);
    return ${from} + (${to} - ${from}) * x;
  };
  for (let k = 0; k < frames; k++) {
    ctx.suspend(k / 60).then(() => {
      state.rpm = revs(k / 60);
      try {
        sound.updateEngine(ctx, sound.engine);
      } catch (error) {
        errors.push(\`\${(k / 60).toFixed(3)} s: \${error}\`);
      }
      ctx.resume();
    });
  }
  const out = (await ctx.startRendering()).getChannelData(0);
  const pcm = Int16Array.from(out, (v) => Math.max(-1, Math.min(1, v)) * 32767);
  const bytes = new Uint8Array(pcm.buffer);
  let text = '';
  for (let k = 0; k < bytes.length; k += 0x8000) text += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
  return { pcm: btoa(text), started, errors };
})()`;

function wav(pcm) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

const site = await serve({ dev: true });
const chrome = await openChrome(800, 600);
try {
  // A page of the site's own origin that runs none of its code: the sound's module is imported into it.
  await chrome.page.send('Page.navigate', { url: `${site.origin}/src/audio/mix.ts` });
  await new Promise((done) => setTimeout(done, 1500));
  const answer = await chrome.page.send('Runtime.evaluate', { expression: RENDER, awaitPromise: true, returnByValue: true });
  if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text);
  const { pcm, started, errors } = answer.result.value;
  for (const error of errors.slice(0, 10)) console.log(`  thrown at ${error}`);
  if (errors.length) console.log(`  ${errors.length} frames threw`);
  writeFileSync(opts.out, wav(Buffer.from(pcm, 'base64')));
  writeFileSync(opts.out.replace(/\.wav$/, '.starts.json'), JSON.stringify(started));
  console.log(`${opts.out}: ${opts.seconds} s, revs ${from}${to === from ? '' : ` to ${to} and back`}`);
} finally {
  chrome.close();
  site.stop();
}

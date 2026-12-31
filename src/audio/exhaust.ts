import type { EngineState } from '../engine/model';
import { SURFACE_CODE } from './roadVoice';
import workletUrl from './synth.worklet.ts?worker&url';

/** How loud the tyres and wind are against the exhaust. A guess, to be tuned by ear. */
const ROAD_LEVEL = 0.55;

/**
 * The exhaust note, and on a stage the tyres and the wind under it, played on the browser's audio thread by
 * an AudioWorklet (`synth.worklet.ts`), which runs the pure voices in `exhaustVoice.ts` and `roadVoice.ts`.
 * Here: the filter, the volumes and the duck, and handing the engine's and the road's state to the audio
 * thread once a frame. The sound button and the duck turn both down together.
 */
export class ExhaustSynth {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private roadNode: AudioWorkletNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  /** Between the volume and the speakers: turned down while the co-driver speaks. */
  private duckGain: GainNode | null = null;
  /** Whether the sound is meant to be on: it comes back with the tab only if it was. */
  private wanted = false;

  constructor(private readonly state: EngineState) {}

  /** AudioWorklet is in every current browser, on a secure page (https, or localhost). */
  static get supported(): boolean {
    return typeof window !== 'undefined' && 'AudioWorkletNode' in window;
  }

  /** Must be called from a click or key press: browsers block audio otherwise. */
  setRunning(on: boolean): boolean {
    if (!this.ctx) this.start();
    const { ctx, gain } = this;
    if (!ctx || !gain) return false;
    this.wanted = on;
    if (on && !document.hidden) void ctx.resume();
    gain.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, on ? 0.08 : 0.06);
    return true;
  }

  /** Turn the engine down a little while something else needs to be heard, such as the co-driver. */
  duck(on: boolean): void {
    if (!this.ctx || !this.duckGain) return;
    this.duckGain.gain.setTargetAtTime(on ? 0.55 : 1, this.ctx.currentTime, on ? 0.06 : 0.25);
  }

  /** Hand the engine's state to the audio thread, and open the filter up as revs rise. Call once per frame. */
  update(): void {
    const { ctx, node, lowpass, state } = this;
    if (!ctx || !node || !lowpass) return;
    const at = ctx.currentTime;
    node.parameters.get('rpm')!.setValueAtTime(state.rpm, at);
    node.parameters.get('throttle')!.setValueAtTime(state.throttle ? 1 : 0, at);
    node.parameters.get('unequal')!.setValueAtTime(state.mode === 'unequal' ? 1 : 0, at);
    if (state.running) lowpass.frequency.setTargetAtTime(420 + state.rpm * 0.32, at, 0.05);
    const road = this.roadNode?.parameters;
    if (!road) return;
    road.get('on')!.setValueAtTime(state.road ? 1 : 0, at);
    if (!state.road) return;
    road.get('speed')!.setValueAtTime(state.road.speed, at);
    road.get('slide')!.setValueAtTime(state.road.slide, at);
    road.get('surface')!.setValueAtTime(SURFACE_CODE[state.road.surface], at);
    road.get('grounded')!.setValueAtTime(state.road.grounded ? 1 : 0, at);
  }

  /** The filter and volumes are there at once; the exhaust joins them when the audio thread has its code. */
  private start(): void {
    const ctx = new AudioContext();
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 500;
    lowpass.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const duckGain = ctx.createGain();
    lowpass.connect(gain);
    gain.connect(duckGain);
    duckGain.connect(ctx.destination);
    Object.assign(this, { ctx, lowpass, gain, duckGain });
    // In a hidden tab the frames stop, so the engine would hold its last note: the audio thread sleeps instead.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend();
      else if (this.wanted) void ctx.resume();
    });

    ctx.audioWorklet
      .addModule(workletUrl)
      .then(() => {
        const node = new AudioWorkletNode(ctx, 'exhaust', {
          numberOfInputs: 0,
          outputChannelCount: [1],
          processorOptions: { rpm: this.state.rpm },
        });
        node.connect(lowpass);
        // The road goes in after the exhaust's filter, below it, but under the same volume and duck.
        const roadNode = new AudioWorkletNode(ctx, 'road', { numberOfInputs: 0, outputChannelCount: [1] });
        const roadLevel = ctx.createGain();
        roadLevel.gain.value = ROAD_LEVEL;
        roadNode.connect(roadLevel);
        roadLevel.connect(gain);
        this.node = node;
        this.roadNode = roadNode;
        this.update();
      })
      .catch((err: unknown) => console.warn('Exhaust sound unavailable:', err));
  }
}

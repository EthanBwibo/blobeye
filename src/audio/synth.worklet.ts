/**
 * The sound's processors, run on the browser's audio thread. They only read their parameters and call the
 * pure voices, so what they play is what the voices' tests hear. Loaded by `exhaust.ts` with `addModule`.
 */
import { createExhaustVoice } from './exhaustVoice';

// What the audio thread's global scope has, which TypeScript's DOM types leave out.
declare const sampleRate: number;
declare function registerProcessor(name: string, processor: unknown): void;
declare class AudioWorkletProcessor {
  constructor(options?: AudioWorkletNodeOptions);
}

type Params = Record<string, Float32Array>;

class ExhaustProcessor extends AudioWorkletProcessor {
  static parameterDescriptors = [
    { name: 'rpm', defaultValue: 850, minValue: 0, automationRate: 'k-rate' },
    { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    { name: 'unequal', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
  ];

  private readonly voice;

  constructor(options: AudioWorkletNodeOptions) {
    super(options);
    this.voice = createExhaustVoice(sampleRate, (options.processorOptions as { rpm: number }).rpm);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][], params: Params): boolean {
    const out = outputs[0]![0]!;
    this.voice.render(out, { rpm: params.rpm![0]!, throttle: params.throttle![0]! > 0.5, mode: params.unequal![0]! > 0.5 ? 'unequal' : 'equal' });
    return true;
  }
}

registerProcessor('exhaust', ExhaustProcessor);

/**
 * The sound's processors, run on the browser's audio thread. They only read their parameters and call the
 * pure voices, so what they play is what the voices' tests hear. Loaded by `exhaust.ts` with `addModule`.
 */
import { createExhaustVoice } from './exhaustVoice';
import { createRoadVoice, surfaceOf } from './roadVoice';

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

/** The tyres and the wind, on a stage. `on` is 0 off a stage: the voice fades to silence and then does no work. */
class RoadProcessor extends AudioWorkletProcessor {
  static parameterDescriptors = [
    { name: 'on', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    { name: 'speed', defaultValue: 0, minValue: 0, automationRate: 'k-rate' },
    { name: 'slide', defaultValue: 0, minValue: 0, automationRate: 'k-rate' },
    { name: 'surface', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
    { name: 'grounded', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
  ];

  private readonly voice = createRoadVoice(sampleRate);

  process(_inputs: Float32Array[][], outputs: Float32Array[][], params: Params): boolean {
    const road =
      params.on![0]! > 0.5
        ? { speed: params.speed![0]!, slide: params.slide![0]!, surface: surfaceOf(params.surface![0]!), grounded: params.grounded![0]! > 0.5 }
        : null;
    this.voice.render(outputs[0]![0]!, road);
    return true;
  }
}

registerProcessor('road', RoadProcessor);

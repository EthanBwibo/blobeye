import { CYLINDERS, CYCLE, LIMIT_RPM, PULSE_DELAY, type HeaderMode } from '../engine/model';

/** What the exhaust is told each block: the engine's revs, the throttle and which headers are on. */
export interface ExhaustInput {
  rpm: number;
  throttle: boolean;
  mode: HeaderMode;
}

export interface ExhaustVoice {
  /** Fill `out` with the next samples of the exhaust note. */
  render(out: Float32Array, input: ExhaustInput): void;
}

/**
 * The exhaust note, synthesised from the firing model. Each pulse that reaches the collector triggers a
 * short damped thump; uneven arrivals make the rumble. Pure: `random` is the only noise, so a test can seed it.
 */
export function createExhaustVoice(sampleRate: number, startRpm: number, random: () => number = Math.random): ExhaustVoice {
  const env = [0, 0, 0, 0];
  const age = [0, 0, 0, 0];
  const freq = [100, 100, 100, 100];
  const amp = [1, 1, 1, 1];
  let phase = 0;
  let rpm = startRpm;

  return {
    render(out, input) {
      const delay = PULSE_DELAY[input.mode];
      const unequal = input.mode === 'unequal';
      const throttle = input.throttle ? 1 : 0;

      for (let i = 0; i < out.length; i++) {
        rpm += (input.rpm - rpm) * 0.0008;
        const step = (rpm * 6) / sampleRate; // crank degrees per sample
        phase += step;
        if (phase >= CYCLE) phase -= CYCLE;

        const decay = Math.exp(-1 / (Math.max(0.006, 24 / rpm) * sampleRate));
        let s = 0;

        for (let k = 0; k < 4; k++) {
          const c = CYLINDERS[k]!;
          let since = phase - ((c.fireAt + delay[c.n]) % CYCLE);
          if (since < 0) since += CYCLE;
          if (since < step) {
            // A pulse just arrived. The long pipes sound lower and a touch quieter.
            const longPipe = unequal && c.side > 0;
            env[k] = 1;
            age[k] = 0;
            freq[k] = (longPipe ? 74 : unequal ? 108 : 96) * (1 + rpm / 9000);
            amp[k] = longPipe ? 0.8 : 1;
          }
          if (env[k]! > 0.0005) {
            const t = age[k]!;
            const f = freq[k]!;
            s +=
              env[k]! *
              amp[k]! *
              (Math.sin(6.2832 * f * t) + 0.45 * Math.sin(6.2832 * f * 2.02 * t) + (random() * 2 - 1) * (0.18 + 0.3 * throttle));
            env[k]! *= decay;
            age[k]! += 1 / sampleRate;
          }
        }

        s += (random() * 2 - 1) * 0.03 * (rpm / LIMIT_RPM) * (0.4 + throttle);
        out[i] = Math.tanh(s * (0.75 + 0.5 * throttle));
      }
    },
  };
}

/**
 * Measuring the stage's frame rate: a log of frame times and what it comes to. Pure, and tested in
 * `perf.test.ts`. The overlay is `src/ui/perfOverlay.ts`, the benchmark `bench.ts`.
 */

/** The last frames' times, in milliseconds, kept in a ring of fixed size: the oldest goes as a new one comes. */
export interface FrameLog {
  readonly ms: Float64Array;
  /** How many frames have been logged in all. Only the last `ms.length` are kept. */
  count: number;
}

export interface FrameSummary {
  /** How many frames, and how long they took in all. */
  frames: number;
  seconds: number;
  /** Frames per second over the whole log. */
  fps: number;
  /** Frame times in milliseconds: the median, the 95th and 99th percentiles, and the slowest. */
  p50: number;
  p95: number;
  p99: number;
  worst: number;
}

export function newFrameLog(capacity: number): FrameLog {
  return { ms: new Float64Array(capacity), count: 0 };
}

export function logFrame(log: FrameLog, ms: number): void {
  log.ms[log.count % log.ms.length] = ms;
  log.count++;
}

/** What the frames kept in the log come to. A percentile is the frame time that many in a hundred are no slower than. */
export function summarize(log: FrameLog): FrameSummary {
  const kept = log.ms.slice(0, Math.min(log.count, log.ms.length)).sort();
  const frames = kept.length;
  let total = 0;
  for (const ms of kept) total += ms;
  const at = (share: number): number => (frames ? kept[Math.max(0, Math.ceil(share * frames) - 1)]! : 0);
  return {
    frames,
    seconds: total / 1000,
    fps: total > 0 ? (frames * 1000) / total : 0,
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    worst: at(1),
  };
}

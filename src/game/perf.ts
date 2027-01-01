/**
 * Measuring the stage's frame rate: a log of frame times and what it comes to, and the switches in the
 * address that turn the measuring on. Pure, and tested in `perf.test.ts`. The overlay is
 * `src/ui/perfOverlay.ts`, the benchmark `bench.ts`.
 */
import { LIGHTS, type Light } from './light';
import { QUALITY_LEVELS, type QualityLevel } from './quality';
import type { WorldStats } from './world';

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

/** The picture's size as drawn, its level, and the share of that level's full size. */
const drawnAt = (last: WorldStats): string => `${last.width}×${last.height} ${last.quality} ${Math.round(last.scale * 100)}%`;

/** One line for the overlay: the frame rate and the slow frames over the log, and what the last frame cost. */
export function perfLine(summary: FrameSummary, last: WorldStats): string {
  const k = Math.round(last.triangles / 1000);
  return `${Math.round(summary.fps)} fps · p95 ${summary.p95.toFixed(1)} ms · ${last.calls} calls · ${k}k tris · ${drawnAt(last)}`;
}

/** One line for the overlay at the end of a benchmark: the whole run, to read off a phone, which has no console. */
export function benchLine(run: FrameSummary, calls: number, last: WorldStats): string {
  const ms = [run.p50, run.p95, run.p99, run.worst].map((each) => each.toFixed(1));
  return `Run: ${Math.round(run.fps)} fps · p50 ${ms[0]} p95 ${ms[1]} p99 ${ms[2]} worst ${ms[3]} ms · ${calls} calls · ${drawnAt(last)}`;
}

export interface PerfFlags {
  /** `?perf`: the frame rate and what a frame costs, on the game's screen. */
  overlay: boolean;
  /**
   * `?bench=<stage>&light=<light>`: straight into that stage at that time of day, driven by the scripted
   * driver and timed. The light is dusk if it is not one of `LIGHTS`. A stage that does not exist is
   * Naivasha, as everywhere else; the result says which was driven.
   */
  bench: { stage: string; light: Light } | null;
  /** `?quality=<lite|standard|high>`: draw the stage at that level, whatever the setting on the device. Null if it is not a level. */
  quality: QualityLevel | null;
}

/** The measuring switches in the address's query string, such as `location.search`. */
export function parsePerfFlags(search: string): PerfFlags {
  const params = new URLSearchParams(search);
  const stage = params.get('bench');
  const light = LIGHTS.find((each) => each === params.get('light')) ?? 'dusk';
  const quality = QUALITY_LEVELS.find((each) => each === params.get('quality')) ?? null;
  return { overlay: params.has('perf'), bench: stage === null ? null : { stage, light }, quality };
}

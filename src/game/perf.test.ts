import { describe, expect, it } from 'vitest';
import { logFrame, newFrameLog, summarize } from './perf';

const logOf = (capacity: number, times: readonly number[]) => {
  const log = newFrameLog(capacity);
  for (const ms of times) logFrame(log, ms);
  return log;
};

describe('summarize', () => {
  it('comes to nothing for no frames', () => {
    expect(summarize(newFrameLog(8))).toEqual({ frames: 0, seconds: 0, fps: 0, p50: 0, p95: 0, p99: 0, worst: 0 });
  });

  it('gives a steady 60 frames a second', () => {
    const summary = summarize(logOf(600, Array(600).fill(1000 / 60)));
    expect(summary.frames).toBe(600);
    expect(summary.seconds).toBeCloseTo(10);
    expect(summary.fps).toBeCloseTo(60);
    for (const ms of [summary.p50, summary.p95, summary.p99, summary.worst]) expect(ms).toBeCloseTo(16.667, 3);
  });

  it('finds the median, the 95th and 99th percentiles and the slowest, in whatever order the frames came', () => {
    // A hundred frames of 1 to 100 ms, shuffled.
    const times = Array.from({ length: 100 }, (_, i) => ((i * 37) % 100) + 1);
    expect(summarize(logOf(100, times))).toEqual({ frames: 100, seconds: 5.05, fps: 100 / 5.05, p50: 50, p95: 95, p99: 99, worst: 100 });
  });

  it('counts frames per second over the time they took, so a few slow frames pull it down', () => {
    // 90 frames of 10 ms and 10 of 100 ms: 1.9 s in all.
    const summary = summarize(logOf(100, [...Array(90).fill(10), ...Array(10).fill(100)]));
    expect(summary.fps).toBeCloseTo(100 / 1.9);
    expect(summary.p50).toBe(10);
    expect(summary.p95).toBe(100);
  });

  it('keeps only the last frames once the log is full', () => {
    const summary = summarize(logOf(4, [500, 400, 1, 2, 3, 4]));
    expect(summary.frames).toBe(4);
    expect(summary.worst).toBe(4);
    expect(summary.seconds).toBeCloseTo(0.01);
  });
});

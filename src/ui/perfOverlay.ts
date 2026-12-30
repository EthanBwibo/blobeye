/**
 * `?perf`: a line along the bottom of the game's screen with the frame rate over the last 120 frames, the
 * 95th percentile frame time, what the last frame cost and how finely it was drawn (`perfLine` in
 * `src/game/perf.ts`). Written twice a second. Give `frame` to the game as its `onFrame`.
 */
import { logFrame, newFrameLog, perfLine, summarize } from '../game/perf';
import type { WorldStats } from '../game/world';

export interface PerfOverlay {
  frame(ms: number, stats: WorldStats): void;
  /** Show this line from now on, in place of the frame rate: a benchmark's result. */
  hold(text: string): void;
}

export function createPerfOverlay(): PerfOverlay {
  const line = document.createElement('div');
  line.className = 'perf';
  line.setAttribute('aria-hidden', 'true');
  const log = newFrameLog(120);
  let since = 0;
  let held = false;
  // It goes in the game's screen, and leaves with it.
  const show = (text: string): void => {
    line.textContent = text;
    if (!line.isConnected) document.getElementById('rally')?.append(line);
  };
  return {
    frame(ms, stats) {
      logFrame(log, ms);
      since += ms;
      if (held || since < 500) return;
      since = 0;
      show(perfLine(summarize(log), stats));
    },
    hold(text) {
      held = true;
      show(text);
    },
  };
}

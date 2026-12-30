/**
 * `?perf`: a line along the bottom of the game's screen with the frame rate over the last 120 frames, the
 * 95th percentile frame time, and what the last frame cost (`perfLine` in `src/game/perf.ts`). Written
 * twice a second. Give the function it returns to the game as its `onFrame`.
 */
import { logFrame, newFrameLog, perfLine, summarize } from '../game/perf';
import type { WorldStats } from '../game/world';

export function createPerfOverlay(): (ms: number, stats: WorldStats) => void {
  const line = document.createElement('div');
  line.className = 'perf';
  line.setAttribute('aria-hidden', 'true');
  const log = newFrameLog(120);
  let since = 0;
  return (ms, stats) => {
    logFrame(log, ms);
    since += ms;
    if (since < 500) return;
    since = 0;
    line.textContent = perfLine(summarize(log), stats);
    // It goes in the game's screen, and leaves with it.
    if (!line.isConnected) document.getElementById('rally')?.append(line);
  };
}

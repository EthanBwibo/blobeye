/**
 * `?bench=<stage>&light=<light>`: a stage at a time of day, driven by the scripted driver from the start to
 * the finish, with every frame timed. Only the run is timed: not the building, nor the count before it.
 * At the finish the result goes on `window.__bench`, and on the console as one line starting `BENCH `, for
 * `scripts/bench.mjs`; with `?perf`, it is also held on the overlay, for a phone. It is drawn at the level
 * `?quality` names, or else the device's own, and always at that level's full size: the setting cannot be
 * changed during it. Nothing is kept or sent: a run by the scripted driver goes on no board and leaves
 * no ghost (see `driver` in `RallyHost`). How to run it and read it: `docs/perf/README.md`.
 */
import type { EngineState } from '../engine/model';
import { autopilot } from './autopilot';
import { benchLine, logFrame, newFrameLog, summarize, type PerfFlags } from './perf';
import type { QualityLevel } from './quality';
import type { PerfOverlay } from '../ui/perfOverlay';
import { chosenLevel, readyToDrive, startRally } from './rally';
import { stageById } from './stages';

/** Room for every frame of a two-minute run at 2000 frames a second. */
const MOST_FRAMES = 1 << 18;

/** The graphics card's own name, as the browser's WebGL sees it: a software renderer here means the CPU drew the frames. */
function graphicsCard(): string {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'no WebGL 2';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
}

const round = (n: number, places = 2): number => Number(n.toFixed(places));

export async function runBench(bench: NonNullable<PerfFlags['bench']>, engine: EngineState, overlay?: PerfOverlay, quality?: QualityLevel): Promise<void> {
  const stage = stageById(bench.stage).id;
  const log = newFrameLog(MOST_FRAMES);
  const cost = { calls: 0, triangles: 0, mostCalls: 0, mostTriangles: 0 };
  // The slowest frame, and when it came on the stage's clock: a stall at the same moment in every run has a cause there.
  const slowest = { ms: 0, at: 0 };
  let done = false;
  // The car's model first, so the run is timed with the car the stage draws.
  await readyToDrive(quality ?? chosenLevel(), bench.light);
  startRally({
    engine,
    stageId: stage,
    light: bench.light,
    quality: quality ?? chosenLevel(),
    fixedScale: true,
    driver: autopilot,
    toggleSound: () => undefined,
    onExit: () => undefined,
    onFrame(ms, stats, trial) {
      overlay?.frame(ms, stats);
      if (trial.phase === 'running') {
        if (ms > slowest.ms) Object.assign(slowest, { ms, at: trial.time });
        logFrame(log, ms);
        cost.calls += stats.calls;
        cost.triangles += stats.triangles;
        cost.mostCalls = Math.max(cost.mostCalls, stats.calls);
        cost.mostTriangles = Math.max(cost.mostTriangles, stats.triangles);
        return;
      }
      if (trial.phase !== 'finished' || done) return;
      done = true;
      const run = summarize(log);
      const result = {
        stage,
        light: bench.light,
        // The run's time on the stage's clock, penalties included, to set against `seconds`, the frames' own time.
        time: round(trial.time, 3),
        penalty: trial.penalty,
        frames: run.frames,
        seconds: round(run.seconds, 3),
        fps: round(run.fps),
        p50: round(run.p50),
        p95: round(run.p95),
        p99: round(run.p99),
        worst: round(run.worst),
        worstAt: round(slowest.at, 1),
        // Draw calls and triangles: the mean over the run's frames, and the most in one.
        calls: Math.round(cost.calls / run.frames),
        triangles: Math.round(cost.triangles / run.frames),
        mostCalls: cost.mostCalls,
        mostTriangles: cost.mostTriangles,
        width: stats.width,
        height: stats.height,
        quality: stats.quality,
        scale: stats.scale,
        viewport: `${innerWidth}x${innerHeight}`,
        pixelRatio: devicePixelRatio,
        renderer: graphicsCard(),
        userAgent: navigator.userAgent,
      };
      overlay?.hold(benchLine(run, result.calls, stats));
      Object.assign(window, { __bench: result });
      console.log('BENCH ' + JSON.stringify(result));
    },
  });
}

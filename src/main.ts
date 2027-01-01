// The type, served from the site: only the weights in use, Latin only (the board's names fall back to the system's type).
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './styles.css';
import { CarSound } from './audio/sound';
import { createEngineState, stepEngine } from './engine/model';
import { DRIVETRAIN, SPLIT_TAGS } from './car/drivetrain';
import { parsePerfFlags } from './game/perf';
import { DRIVE_OFF_SHEET, xrayAmount } from './scene/camera';
import { createEngineScene, type EngineScene } from './scene/engineScene';
import { PART_NAMES, PART_TAGS, type EnginePart } from './scene/engineParts';
import { bindControls } from './ui/controls';
import { initIntro } from './ui/intro';
import { initRallyGate } from './ui/rallyGate';
import { clearFraction, initNotes, notesRight, trackDockHeight } from './ui/layout';
import { updateReadouts } from './ui/readouts';
import { createPerfOverlay } from './ui/perfOverlay';
import { initScroll } from './ui/scroll';
import { offsetFrom, sheetAt, visibleSheets } from './ui/sheets';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Measuring the stage: `?perf` shows its frame rate, `?bench` drives it and times it (docs/perf/README.md).
const perf = parsePerfFlags(location.search);
const perfOverlay = perf.overlay ? createPerfOverlay() : undefined;
const state = createEngineState();
const sound = new CarSound(state);
// The recordings are fetched on the first touch of the page, so they are not in the way of its loading.
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => sound.preload(), { once: true, passive: true });

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const cylinderLabels = [1, 2, 3, 4].map((n) => document.getElementById(`t${n}`)!);
const frontLabel = document.getElementById('tfront')!;
const loadingLabel = document.getElementById('carLoading')!;
initNotes();
// The names on the X-ray sheet's drawing come from the same list as the parts themselves.
const xraySheet = document.getElementById('xraySheet');
const tag = (className: string, text: string): HTMLElement => {
  const label = document.createElement('div');
  label.className = className;
  label.textContent = text;
  canvas.parentElement!.append(label);
  return label;
};
const partLabels = (xraySheet ? DRIVETRAIN : []).map((part) => tag('tag part', part.label));
// The front's and the rear's share of the drive, named on the torque's flow.
const splitLabels = (xraySheet ? SPLIT_TAGS : []).map((split) => tag('tag split', split.label));
// The names of the turbo, intercooler, intake manifold and timing belt cover, each shown on the engine sheets that show it.
const enginePartLabels = {} as Record<EnginePart, HTMLElement>;
for (const name of PART_NAMES) enginePartLabels[name] = tag('tag part engine', PART_TAGS[name].label);

// Every sheet has a number in the story, which the camera follows.
const allSheets = Array.from(document.querySelectorAll<HTMLElement>('.view'));
let sheets = visibleSheets(allSheets);
window.addEventListener('resize', () => (sheets = visibleSheets(allSheets)));

// The drawing needs WebGL. Without it the notes and readouts still work.
let scene: EngineScene | null = null;
try {
  scene = createEngineScene(canvas, state, { cylinders: cylinderLabels, front: frontLabel, loading: loadingLabel, parts: partLabels, splits: splitLabels, engineParts: enginePartLabels }, reducedMotion);
} catch (err) {
  console.warn('3D drawing unavailable:', err);
  document.getElementById('nogl')!.hidden = false;
  for (const label of [...cylinderLabels, frontLabel, loadingLabel, ...partLabels, ...splitLabels, ...Object.values(enginePartLabels)]) label.hidden = true;
}

bindControls(state, {
  onHeaders: (mode) => scene?.setHeaders(mode),
  onEngineToggle: (running) => CarSound.supported && sound.setRunning(running),
});

if (scene) {
  const s = scene;
  // In development only: lets a script pose the car for screenshots.
  if (import.meta.env.DEV) Object.assign(window, { holdTurn: s.holdTurn });
  // The drawing sits in the space the notes and dock leave, so re-measure when either changes size.
  const fit = () => s.resize(clearFraction(), notesRight());
  window.addEventListener('resize', fit);
  trackDockHeight(fit);
  void document.fonts?.ready.then(fit);
  fit();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => s.applyTheme());
  new MutationObserver(() => s.applyTheme()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
}

// The intro holds the page until the visitor chooses; "with sound" presses the dock's own engine button.
const scroll = initScroll(sheets.map((s) => s.el), reducedMotion);
initIntro(scroll, reducedMotion, (withSound) => {
  if (withSound) document.getElementById('sound')?.click();
});

// The Safari stage takes over the screen, the keys and the engine's revs while it is being driven.
let playing = false;
const rally = initRallyGate({
  engine: state,
  onStart() {
    playing = true;
    scroll.lock();
  },
  duckEngine: (on) => sound.duck(on),
  lendCar: () => scene?.lendCar() ?? null,
  onFrame: perfOverlay?.frame,
  quality: perf.quality ?? undefined,
  onExit() {
    playing = false;
    scene?.park();
    scroll.unlock();
  },
});

// The benchmark goes straight into the stage, as the way in would, but without the drive off the sheet.
if (perf.bench) {
  const bench = perf.bench;
  playing = true;
  scroll.lock();
  document.body.classList.add('rally-on');
  // With the sound on, as a player has it, so its cost is in the frame times. It plays only where the browser lets a page start sound by itself.
  document.getElementById('sound')?.click();
  void import('./game/bench').then(({ runBench }) => runBench(bench, state, perfOverlay, perf.quality ?? undefined));
}

/** Scroll position measured in sheets of the story: 0 at the first sheet. */
function currentSheet(): number {
  return sheetAt(
    window.scrollY,
    sheets.map((s) => ({ top: s.el.offsetTop, index: s.index })),
  );
}

/** How far the X-ray has come on, 0 to 1. */
function currentXray(): number {
  const i = sheets.findIndex((s) => s.el === xraySheet);
  if (i < 0) return 0;
  return xrayAmount(offsetFrom(window.scrollY, sheets.map((s) => s.el.offsetTop), i));
}

let previous = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  sound.update();
  if (!playing) {
    const sheet = currentSheet();
    stepEngine(state, dt, reducedMotion);
    scene?.render(dt, sheet, currentXray());
    updateReadouts(state, scene?.firing ?? [], cylinderLabels);
    // On the Safari sheet the car pulls away, and the stage takes it, in one shot.
    rally.update(Math.abs(sheet - DRIVE_OFF_SHEET) < 0.03, sheet < DRIVE_OFF_SHEET - 0.1, scene?.carLeaving ?? false);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

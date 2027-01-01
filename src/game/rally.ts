/**
 * The Safari stages: a time trial seen from a chase camera behind the car. This file runs the game and is
 * the only part that touches the page. The driving is in `handling.ts`, the road and the clock in
 * `stage.ts`, the three stages in `stages.ts`, what lies on the road in `hazards.ts`, the co-driver's calls
 * in `notes.ts` and `codriver.ts` (with their icons in `paceIcons.ts` and voice in `voice.ts`), the splits
 * and medals in `splits.ts`, the ghost in `ghost.ts`, the camera and the start in `chase.ts`, the rev meter
 * in `instruments.ts`, the map in `minimap.ts`, the touch screen in `touch.ts`, and the drawing in `world.ts`.
 *
 * It is loaded on demand (see `src/ui/rallyGate.ts`), so nothing here may be imported by the main page.
 */
import './rally.css';
import type { EngineState } from '../engine/model';
import { WHEELS } from '../car/model';
import { createBoardHud, type BoardHud } from './boardHud';
import { CAMERA_NAMES, chaseFov, chaseView, countdown, mountFov, mountView, newChase, nextCamera, onBoard, readCamera, rigFor, stepChase, type CameraMode, type Chase } from './chase';
import { angleToRoad, dueCalls, isStale, joinCalls, newWrongWay, stepWrongWay, wantsLights, type WrongWay } from './codriver';
import { beatsGhost, finishGhost, ghostAt, ghostText, newRecorder, packReplay, parseGhost, record, unpackReplay, type Ghost, type Recorder } from './ghost';
import { carSpeeds, easeSteer, engineRpm, gearFor, type DriveInput } from './handling';
import { firstPad } from './gamepad';
import { groundAt } from './hazards';
import { kmh, needleAngle, revMeterSvg, DIAL } from './instruments';
import { boardKey, openBoard, SEASON, STAGE_ID, type Board } from './leaderboard';
import { LIGHT_NAMES, SKIES, lampStrength, lightFor, nextLight, readLightChoice, type Light, type LightChoice } from './light';
import { minimapSvg } from './minimap';
import { paceNotes, shownAt, type Note } from './notes';
import { caption, cautionSvg, signSvg, tone } from './paceIcons';
import { scatter } from './scenery';
import { MEDALS, formatGap, keepBest, medalFor, medalNote, paceLine, paceTargets, parseBestRun, sectorGap, sectorTimes, verdict, type BestRun, type MedalTimes } from './splits';
import { drawCard, shareCard, type Card } from './shareCard';
import { PLATE_WORD } from '../car/plates';
import { canReset, creaturesAt, formatTime, locate, newTrial, resetToRoad, stepTrial, worldTime, type Stage, type Trial } from './stage';
import { STAGES, buildStageOf, moveRenamed, stageById, type StageDef } from './stages';
import { STEERING_NAMES, buzz, buzzFor, createTouchPads, nextSteering, readSteering, tiltSteer, type Steering, type TouchPads } from './touch';
import { createVoice } from './voice';
import { QUALITY, QUALITY_NAMES, levelFor, newScaling, nextQuality, readQuality, stepScaling, type QualityChoice, type QualityLevel, type Scaling } from './quality';
import { UNIT, createWorld, type Puff, type World, type WorldStats } from './world';
import { HIT } from './hazards';
import { roadSoundOf, type Ear } from './roadSound';
import { bearingInModel, blendOrbit, farShown, introCar, introDone, orbitOf, revealReach, swung, viewOf, type Orbit } from './intro';
import type { Handoff } from '../scene/handoff';
import { carModel, loadCarModel } from './carModel';
import { envAssets, loadEnvAssets, photoSky, skyFor, type EnvAssets } from './envAssets';

export interface RallyHost {
  /** The engine the sound listens to. The game sets its revs from the road speed, and where the tyres are. */
  engine: EngineState;
  /**
   * The drawing's shot as its car drives off the sheet: where its camera stood and how fast the car was going.
   * The stage's own car takes the drawing's place in that shot, and the stage opens on it (see `intro.ts`).
   */
  handoff?: Handoff | null;
  /** Turn the engine sound on or off, the same as the dock's button. */
  toggleSound(): void;
  /** Called when the player leaves. */
  onExit(): void;
  /** Turn the engine down a little while the co-driver speaks. */
  duckEngine?(on: boolean): void;
  /** For measuring (see `bench.ts`): the stage to start on, instead of the last one picked. */
  stageId?: string;
  /** For measuring: the time of day for every run, instead of one at random. */
  light?: Light;
  /** For measuring: draw at this level, whatever the setting says. */
  quality?: QualityLevel;
  /** For measuring: draw every frame at the level's full size, with no automatic resolution, so runs compare. */
  fixedScale?: boolean;
  /** For measuring: drives the car instead of the player. A run it drives is kept nowhere: not on a board, nor as the best run or the ghost. */
  driver?(stage: Stage, trial: Trial): DriveInput;
  /** Told after each frame is drawn: the milliseconds since the last one, what the frame cost, and the run as it stands. */
  onFrame?(ms: number, stats: WorldStats, trial: Readonly<Trial>): void;
}

export interface Rally {
  stop(): void;
}

/** The driving runs in fixed steps, so a run is the same on a slow screen as on a fast one. */
const STEP = 1 / 120;
/** What is kept on this device, besides the top ten (see `leaderboard.ts`). */
const KEYS = {
  /** The best run's time and splits, for each stage. Naivasha's keeps the key it had before there were others. */
  run: (stage: string) => (stage === STAGE_ID ? 'blobeye.rally.run' : `blobeye.rally.run.${stage}`),
  ghost: (stage: string) => `blobeye.rally.ghost.${stage}`,
  /** The last stage picked, which ghost is raced, whether the phone steers by tilting, and whether the co-driver speaks. */
  stage: 'blobeye.rally.stage',
  /** 'off', 'best' or 'record'. It was 'on' or 'off' before there was a record to race, and 'on' reads as 'best'. */
  ghostMode: 'blobeye.rally.ghost-on',
  /** Whether the headlights are on. */
  lights: 'blobeye.rally.lights',
  /** Which camera: 'close', 'far' or 'bonnet'. A 'cockpit' kept from before reads as 'bonnet'. */
  camera: 'blobeye.rally.camera',
  /** On a touch screen, how to steer: 'wheel', 'tilt' or 'pads'; and whether the handbrake lever is shown ('on' or 'off'). */
  steering: 'blobeye.rally.steering',
  handbrake: 'blobeye.rally.handbrake',
  /** How finely the stage is drawn: 'auto', 'high', 'standard' or 'lite' (see `quality.ts`). */
  quality: 'blobeye.rally.quality',
  /** The time of day: 'random', 'dawn', 'midday', 'dusk' or 'night' (see `light.ts`). */
  light: 'blobeye.rally.light',
  /** Whether the phone steered by tilting, from before there was a choice of three: read only if `steering` is not set. */
  tilt: 'blobeye.rally.tilt',
  voice: 'blobeye.rally.codriver',
} as const;
/** Once a visit, before anything is read: carry what a renamed stage kept on this device over to its new name. */
let moved = false;
const moveRenamedStages = (): void => {
  if (moved) return;
  moved = true;
  try {
    moveRenamed(window.localStorage, (id) => [KEYS.run(id), KEYS.ghost(id), boardKey(id)], KEYS.stage);
  } catch {
    /* storage is switched off: there is nothing to move */
  }
};

/** How long a sector time stays up in the middle of the screen, in seconds. */
const SECTOR_FLASH = 2.6;
/** The ghost stays on the line this long after it finishes, then goes. */
const GHOST_LINGER = 2;

/** Which ghost is raced: none, the best run on this device, or the stage record on the shared board. G goes round them in this order. */
type GhostMode = 'off' | 'best' | 'record';
const GHOST_MODES: readonly GhostMode[] = ['off', 'best', 'record'];
const readGhostMode = (stored: string | null): GhostMode => (stored === 'off' || stored === 'record' ? stored : 'best');

/** A phone or a tablet: a touch screen and no mouse. It gets the touch pads. */
const touchScreen = (): boolean => matchMedia('(hover: none) and (pointer: coarse)').matches;

const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* it still stands for this visit */
  }
};

/** The level the setting on this device comes to. */
export const chosenLevel = (): QualityLevel =>
  levelFor(readQuality(read(KEYS.quality)), { memory: (navigator as { deviceMemory?: number }).deviceMemory, cores: navigator.hardwareConcurrency });

interface Built {
  def: StageDef;
  level: QualityLevel;
  /** The scenery it was built with: built again once it has come, if it had not. */
  env: EnvAssets | null | undefined;
  stage: Stage;
  world: World;
  notes: Note[];
}

// One stage and its drawing are built at a time and kept, so driving it again starts at once.
let built: Built | null = null;
let failed = false;
/** The automatic resolution, kept with the drawing between visits. It starts again at full size on a new level. */
let scaling: Scaling = newScaling();
function build(def: StageDef, level: QualityLevel): Built {
  const env = envAssets(level);
  if (built && built.def.id === def.id && built.level === level && built.env === env) return built;
  // Only one drawing at a time: a phone cannot hold several.
  built?.world.dispose();
  built = null;
  const stage = buildStageOf(def);
  built = { def, level, env, stage, world: createWorld(stage, { bush: def.bush, quality: level, car: carModel(), env }), notes: paceNotes(stage) };
  return built;
}

/** The longest the car's model is waited for before the stage is built with the drawing's car instead, in ms. */
const CAR_PATIENCE = 8000;

/**
 * Wait for the car's model (`carModel.ts`) and the scenery for the level (`envAssets.ts`), so the stage is built
 * with them, and for a time of day's sky if it is known: until they have come, could not be had, or
 * `CAR_PATIENCE` has gone by. Never fails. Call it before `startRally`.
 */
export const readyToDrive = (quality: QualityLevel = chosenLevel(), light?: Light): Promise<void> =>
  Promise.race([
    Promise.all([loadCarModel(), loadEnvAssets(quality), light && photoSky(quality) ? skyFor(light) : null]),
    new Promise((done) => setTimeout(done, CAR_PATIENCE)),
  ]).then(() => undefined);

/**
 * Build the stage ahead of time, when the page is idle, so the cut from the drawing into the game is
 * instant: once the car's model has come. Safe to call more than once. If it cannot be built, `startRally` will say so.
 */
export function warmRally(quality?: QualityLevel): void {
  moveRenamedStages();
  if (built || failed) return;
  const run = (): void => {
    if (built || failed) return;
    try {
      build(stageById(read(KEYS.stage)), quality ?? chosenLevel());
    } catch {
      failed = true;
    }
  };
  void readyToDrive(quality ?? chosenLevel()).then(() => {
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 600 });
    else setTimeout(run, 0);
  });
}

interface Dust extends Puff {
  vx: number;
  vy: number;
  rise: number;
  age: number;
  life: number;
  size: number;
}

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** The phone's tilt as it was last heard, for steering by it. */
interface Tilt {
  beta: number;
  gamma: number;
  heard: boolean;
}

export function startRally(host: RallyHost): Rally {
  moveRenamedStages();
  const touch = touchScreen();
  let current = build(stageById(host.stageId ?? read(KEYS.stage)), host.quality ?? chosenLevel());
  let { stage, world, notes } = current;
  if (host.fixedScale) scaling = newScaling();
  world.setScale(scaling.scale);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let trial: Trial = newTrial(stage);
  // In development only: what the frame's draw calls are, for `scripts/census.mjs`.
  if (import.meta.env.DEV) Object.assign(window, { __census: () => world.census() });

  // --- The page: the drawing and a few readouts
  const root = document.createElement('div');
  root.id = 'rally';
  root.tabIndex = -1;
  root.classList.toggle('touch', touch);
  root.setAttribute('role', 'application');
  root.setAttribute(
    'aria-label',
    touch
      ? 'Safari stage time trial. The steering bottom left; the brake and throttle bottom right, with the handbrake if it is turned on in the settings. The camera button top right changes the view.'
      : 'Safari stage time trial. Arrow keys or W A S D to drive, Space for the handbrake, R to restart or, when stuck, to get back on the road, C to change the camera, L for the headlights, V for the co-driver, G for the ghost, 1 to 3 to pick a stage, Escape to leave.',
  );
  const stageButtons = STAGES.map((def, i) => `<button type="button" class="tool" data-stage="${def.id}"><b>${def.name}</b><small>${touch ? def.blurb : `${i + 1} · ${def.blurb}`}</small></button>`).join('');
  const sectors = stage.checkpoints.length + 1;
  root.innerHTML = `
    <div class="way"></div>
    <div class="hud clock"><span data-stage-name></span><b data-time>0:00.00</b><em class="penalty" data-penalty hidden></em></div>
    <div class="hud splits" data-splits>${Array.from({ length: sectors }, (_, i) => `<span data-split><i>Sector ${i + 1}</i><u>–</u><em></em></span>`).join('')}</div>
    <div class="pace" data-pace hidden><div class="note now" data-pace-now></div><div class="note then" data-pace-then></div></div>
    <p class="sr" aria-live="polite" data-pace-said></p>
    <div class="hud sector" data-sector hidden><span data-sector-name></span><b data-sector-time></b><em data-sector-gap></em></div>
    <div class="wrongway" data-wrongway role="alert" hidden>Wrong way</div>
    <button type="button" class="hud reset" data-reset hidden>Reset to road<small>R</small></button>
    <div class="hud minimap" data-map></div>
    <div class="hud gauges"><div class="dial">${revMeterSvg()}</div><div class="readout"><span>Gear</span><b data-gear>1</b><span>km/h</span><b data-speed>0</b></div></div>
    <button type="button" class="hud codriver" data-codriver aria-pressed="true">Co-driver · on</button>
    <div class="side" data-side>
      <button type="button" class="tool camera" data-camera title="Camera: close chase, far chase or bonnet. C to change.">Camera · Close chase</button>
      <button type="button" class="tool corner touch-only" data-drawer-toggle aria-expanded="false" aria-controls="rally-drawer">Map · sectors</button>
      <div class="drawer" id="rally-drawer" data-drawer></div>
      <div class="tools" role="group" aria-label="Game controls">
        <button type="button" class="tool" data-tool="ghost" aria-pressed="true">Ghost</button>
        <button type="button" class="tool" data-tool="lights" aria-pressed="false">Lights off</button>
        <button type="button" class="tool touch-only" data-tool="steering">Steering · Wheel</button>
        <button type="button" class="tool touch-only" data-tool="handbrake" aria-pressed="false">Handbrake off</button>
        <button type="button" class="tool" data-tool="quality">Quality · Auto</button>
        <button type="button" class="tool" data-tool="light">Time of day · Random</button>
        <button type="button" class="tool touch-only" data-tool="sound">Sound</button>
        <button type="button" class="tool touch-only" data-tool="again">Again</button>
        <button type="button" class="tool touch-only" data-tool="leave">Leave</button>
      </div>
    </div>
    <div class="hud call" data-call aria-live="assertive"><b data-call-big></b><strong data-verdict hidden></strong><span class="targets" data-targets hidden></span><button type="button" class="tool share" data-share hidden disabled>Share</button><span data-call-small></span><span class="stages" data-stages role="group" aria-label="Stage">${stageButtons}</span><small data-credit hidden>Unofficial fan project. Subaru didn't ask for this.<br>Car: <a href="https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-2004-custom-08296bc950364621b6174a3078bb19e0" target="_blank" rel="noopener">"Subaru Impreza WRX STi 2004 Custom"</a> by <a href="https://sketchfab.com/MACCGI" target="_blank" rel="noopener">Mac CGI</a>, <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></small></div>
    <div class="hud keys"><span>Arrows or WASD · drive</span><span>Space · handbrake</span><span>R · restart</span><span>C · camera</span><span>L · lights</span><span>M · sound</span><span>V · co-driver</span><span>G · ghost</span><span>1–3 · stage</span><span>Esc · leave</span></div>
    <div class="turn" data-turn><b>Turn your phone sideways</b><span>The stage is drawn for landscape</span></div>`;
  root.prepend(world.canvas);
  const part = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [timeEl, callEl, callBig, callSmall, credit, wayEl] = [part('[data-time]'), part('[data-call]'), part('[data-call-big]'), part('[data-call-small]'), part('[data-credit]'), part('.way')];
  const [paceEl, paceNow, paceThen, paceSaid, verdictEl, targetsEl, stageName] = [part('[data-pace]'), part('[data-pace-now]'), part('[data-pace-then]'), part('[data-pace-said]'), part('[data-verdict]'), part('[data-targets]'), part('[data-stage-name]')];
  const [side, stagesEl, mapEl] = [part('[data-side]'), part('[data-stages]'), part('[data-map]')];
  const [sectorEl, sectorName, sectorTime, sectorGapEl, wrongEl] = [part('[data-sector]'), part('[data-sector-name]'), part('[data-sector-time]'), part('[data-sector-gap]'), part('[data-wrongway]')];
  const [gearEl, speedEl, codriverEl] = [part('[data-gear]'), part('[data-speed]'), part<HTMLButtonElement>('[data-codriver]')];
  const resetEl = part<HTMLButtonElement>('[data-reset]');
  const penaltyEl = part('[data-penalty]');
  // On a phone only the clock, the next call, a small rev meter and the controls stay on the road. The
  // sectors, the map, the co-driver switch and the tools wait in a drawer behind a button in the corner.
  const drawer = part('[data-drawer]');
  const drawerToggle = part<HTMLButtonElement>('[data-drawer-toggle]');
  if (touch) drawer.append(part('[data-splits]'), mapEl, codriverEl, part('.tools'));
  const openDrawer = (open: boolean): void => {
    root.classList.toggle('open', open);
    drawerToggle.setAttribute('aria-expanded', String(open));
    drawerToggle.textContent = open ? 'Close' : 'Map · sectors';
  };
  drawerToggle.addEventListener('click', () => {
    openDrawer(!root.classList.contains('open'));
    root.focus();
  });
  const needle = root.querySelector<SVGElement>('[data-needle]')!;
  const revsEl = root.querySelector<SVGElement>('svg.revs')!;

  /** The minimap of the stage being driven, drawn again when the stage changes. */
  let map = minimapSvg(stage);
  let mapCar: SVGCircleElement | null = null;
  const drawMap = (): void => {
    map = minimapSvg(stage);
    mapEl.innerHTML = map.svg;
    mapCar = mapEl.querySelector<SVGCircleElement>('[data-car]');
  };
  drawMap();

  // --- The co-driver's voice, and the button that turns it on and off
  const voice = createVoice(read(KEYS.voice) !== 'off');
  const showVoice = (): void => {
    codriverEl.textContent = voice.available ? `Co-driver · ${voice.on ? 'on' : 'off'}` : 'Co-driver · no voice here';
    codriverEl.setAttribute('aria-pressed', String(voice.on));
    codriverEl.disabled = !voice.available;
  };
  const toggleVoice = (): void => {
    if (!voice.available) return;
    voice.on = !voice.on;
    write(KEYS.voice, voice.on ? 'on' : 'off');
    if (!voice.on) voice.hush();
    showVoice();
  };
  codriverEl.addEventListener('click', () => {
    toggleVoice();
    // The keys belong to the game, not the button.
    root.focus();
  });
  showVoice();
  const splitRows = Array.from(root.querySelectorAll<HTMLElement>('[data-split]'));
  const tool = (name: string) => part<HTMLButtonElement>(`[data-tool="${name}"]`);
  let medalEls: HTMLElement[] = [];
  let bestEl: HTMLElement = targetsEl;

  // The top ten for the stage, and the name box on the finish panel. When the box closes the keys come back to the game.
  // This season's times on the shared top ten also set the medal times (`paceTargets`): no request of their own.
  let shared: Board = openBoard(current.def.id);
  let seasonTimes: number[] = [];
  const openHud = (): BoardHud =>
    createBoardHud(side, callEl, () => root.focus(), shared, touch, (entries, online) => {
      seasonTimes = online ? entries.map((entry) => entry.time) : [];
    });
  /** The medal times for the run on the end screen: set at the finish, from the season's pace or the stage's own. */
  let medalTimes: MedalTimes = { targets: current.def.targets, benchmark: null };

  // --- The share card: drawn as the run finishes, so a tap can hand it straight to the share sheet
  const shareEl = part<HTMLButtonElement>('[data-share]');
  let card: { about: Card; picture: Blob | null } | null = null;
  const prepareCard = (about: Card): void => {
    const pending = { about, picture: null as Blob | null };
    card = pending;
    shareEl.disabled = true;
    shareEl.textContent = 'Share';
    drawCard(about, root).then(
      (picture) => {
        if (card !== pending) return;
        pending.picture = picture;
        shareEl.disabled = picture === null;
      },
      (error) => console.warn('The share card could not be drawn:', error),
    );
  };
  shareEl.addEventListener('click', () => {
    const ready = card;
    root.focus();
    if (!ready?.picture) return;
    const url = `${location.origin}${location.pathname}`;
    shareCard(ready.picture, ready.about, url).then(
      (how) => {
        if (card === ready && how !== 'cancelled') shareEl.textContent = how === 'shared' ? 'Shared' : 'Saved';
      },
      (error) => console.warn('The share card could not be shared:', error),
    );
  });
  let board = openHud();

  // The colours are read from the game's own screen, which carries the time of day.
  const repaint = (): void => world.applyTheme(root);
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  scheme.addEventListener('change', repaint);
  const resize = (): void => world.resize(window.innerWidth, window.innerHeight);
  resize();
  window.addEventListener('resize', resize);

  // --- The phone held upright: the stage waits, and asks to be turned
  const upright = matchMedia('(orientation: portrait)');
  const waitingForTurn = (): boolean => touch && upright.matches;

  // --- The run: the car, the camera, and the 3-2-1 before it may move
  let cameraMode: CameraMode = readCamera(read(KEYS.camera));
  let chase: Chase = newChase(trial.car, rigFor(cameraMode));
  /** Seconds since the car lined up. */
  let waited = 0;
  let steer = 0;
  /** How hard the brake was pressed in the last step, for the brake lamps. */
  let braking = 0;
  let rolled = 0;
  let dive = 0;
  let lean = 0;
  /** The nose up or down with the slope of the road, in radians. Up is positive. */
  let tilt = 0;
  const dust: Dust[] = [];
  /** The player's best run on this device for this stage, and the one this run is measured against: the best as it stood at the start. */
  const readBest = (): BestRun | null => parseBestRun(read(KEYS.run(current.def.id)));
  let best = readBest();
  let rival = best;
  /** The ghost: the best run on this device as a recording, the one being raced this run, and this run's own recording. */
  const readGhost = (): Ghost | null => parseGhost(read(KEYS.ghost(current.def.id)), current.def.id);
  let ghost = readGhost();
  let racing = ghost;
  let recorder: Recorder = newRecorder();
  let ghostMode = readGhostMode(read(KEYS.ghostMode));
  /**
   * The stage record as a ghost: the fastest run on the shared board that has a replay. Its replay is only
   * fetched while that ghost is picked, and again at each start, as the record may have fallen since.
   */
  let stageRecord: { ghost: Ghost; name: string } | null = null;
  let recordState: 'idle' | 'loading' | 'ready' | 'none' | 'away' = 'idle';
  /** Counts the fetches, so an answer that comes back after another stage is picked is ignored. */
  let recordAsk = 0;
  const pickRacing = (): Ghost | null => (ghostMode === 'best' ? ghost : ghostMode === 'record' ? (stageRecord?.ghost ?? null) : null);
  /** How many sectors are on the screen, so the rows are only written when one is done. */
  let shownSplits = -1;
  /** The next call the co-driver has not yet said, and the wrong-way warning. */
  let nextCall = 0;
  let wrong: WrongWay = newWrongWay();
  /** Seconds left on the sector time in the middle of the screen. */
  let flash = 0;
  /** Which calls are drawn at the top, so the icons are only drawn again when they change. */
  let shownCalls = '';
  /** The calls painted under the stage before the run (`warmCalls`). */
  let warm: HTMLElement[] = [];
  let ducked = false;
  /** How hard the camera is shaking after a hit, 1 at the moment of it, dying away. */
  let shake = 0;
  /**
   * The way in from the drawing sheet, while it lasts: seconds into it, the drawing's camera as seen from the
   * car, its lens and framing, and the pace the car left the sheet at. Null once the count has started.
   */
  let intro: { time: number; from: Orbit; fov: number; shift: readonly [number, number]; pace: number; at: { x: number; y: number } } | null = null;
  const endIntro = (): void => {
    if (!intro) return;
    intro = null;
    root.classList.remove('intro');
    world.setReveal(Infinity);
  };
  const restart = (): void => {
    endIntro();
    shake = 0;
    trial = newTrial(stage);
    trial.index = locate(stage, trial.car.x, trial.car.y, trial.index).index;
    chase = newChase(trial.car, rigFor(cameraMode));
    board.reset();
    waited = steer = dive = lean = tilt = 0;
    dust.length = 0;
    rival = best;
    racing = pickRacing();
    if (ghostMode === 'record') fetchRecord();
    recorder = newRecorder();
    record(recorder, 0, { ...trial.car, height: trial.height });
    shownSplits = -1;
    nextCall = 0;
    wrong = newWrongWay();
    flash = 0;
    shownCalls = '';
    gearNow = 1;
    voice.hush();
    askedForLights = false;
    relight();
  };
  /** The time of day for the next run: the one set for measuring, the one chosen, or for Random one picked afresh. */
  const relight = (): void => {
    light = host.light ?? lightFor(lightChoice, Math.random());
    root.dataset.light = light;
    world.setLight(light);
    repaint();
  };

  // --- The headlights, and the co-driver asking for them on a night run
  let light: Light = 'dusk';
  let lightsOn = read(KEYS.lights) === 'on';
  /** Whether the co-driver has asked for the lights this run. */
  let askedForLights = false;
  const toggleLights = (): void => {
    lightsOn = !lightsOn;
    write(KEYS.lights, lightsOn ? 'on' : 'off');
    showTools();
  };
  /** Early in the count, on a night run with the lights off, the co-driver says so. Once a run. */
  const callForLights = (): void => {
    if (!wantsLights(SKIES[light].dark, lightsOn, askedForLights, waited)) return;
    askedForLights = true;
    voice.say('Lights!', { urgent: true });
    setText(paceSaid, 'Lights!');
  };

  // --- Stuck off the road: after a moment, a way back onto it
  const backOnRoad = (): void => {
    if (!canReset(trial)) return;
    resetToRoad(stage, trial);
    chase = newChase(trial.car, rigFor(cameraMode));
    steer = 0;
    resetEl.hidden = true;
  };
  resetEl.addEventListener('click', () => {
    backOnRoad();
    root.focus();
  });

  /** The times to beat on the end screen, each with what it means, and where they come from. */
  const showTargets = (): void => {
    const each = MEDALS.map((medal) => `<i data-medal="${medal}">${capital(medal)} ${formatTime(medalTimes.targets[medal])}<small>${medalNote(medal, medalTimes)}</small></i>`);
    targetsEl.innerHTML = `${each.join('')}<i data-best></i><i class="pace-line">${paceLine(medalTimes, formatTime)}</i>`;
    medalEls = Array.from(targetsEl.querySelectorAll<HTMLElement>('[data-medal]'));
    bestEl = targetsEl.querySelector<HTMLElement>('[data-best]')!;
  };

  /** The stage's own words on the screen: its name, and its times to beat. */
  const labelStage = (): void => {
    const { def } = current;
    stageName.textContent = `${def.name} · Time`;
    showTargets();
    for (const button of stagesEl.querySelectorAll<HTMLElement>('[data-stage]')) button.setAttribute('aria-pressed', String(button.dataset.stage === def.id));
  };
  labelStage();

  /** Draw a stage built afresh, at its level, in place of the one on the screen. False if it could not be built. */
  const rebuild = (def: StageDef, level: QualityLevel): boolean => {
    let next: Built;
    try {
      next = build(def, level);
    } catch (err) {
      console.warn('The stage could not be built:', err);
      return false;
    }
    world.canvas.remove();
    current = next;
    ({ stage, world, notes } = current);
    root.prepend(world.canvas);
    warmCalls();
    world.setScale(scaling.scale);
    resize();
    drawMap();
    return true;
  };

  /** Change stage. Only between runs: before the clock starts, or after the finish. Never while measuring: a tap on a phone would change what is timed. */
  const pickStage = (def: StageDef): void => {
    if (trial.phase === 'running' || host.stageId) return;
    write(KEYS.stage, def.id);
    if (def.id === current.def.id || !rebuild(def, current.level)) return;
    board.dispose();
    seasonTimes = [];
    medalTimes = { targets: current.def.targets, benchmark: null };
    card = null;
    shared = openBoard(current.def.id);
    board = openHud();
    best = readBest();
    ghost = readGhost();
    stageRecord = null;
    recordState = 'idle';
    labelStage();
    restart();
    root.focus();
  };
  stagesEl.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-stage]')?.dataset.stage;
    if (id) pickStage(stageById(id));
  });

  // --- Which ghost, and the phone's tilt
  /** What the ghost button says: which ghost, and for the record, whose run it is or why there is none. */
  const ghostLabel = (): string => {
    if (ghostMode === 'off') return 'Ghost off';
    if (ghostMode === 'best') return ghost ? `Ghost · my best ${formatTime(ghost.time)}` : 'Ghost · my best (none yet)';
    if (recordState === 'ready' && stageRecord) return `Ghost · ${stageRecord.name} ${formatTime(stageRecord.ghost.time)}`;
    if (recordState === 'none') return 'Ghost · no record replay yet';
    if (recordState === 'away') return 'Ghost · record out of reach';
    return 'Ghost · loading record';
  };
  const showTools = (): void => {
    tool('lights').setAttribute('aria-pressed', String(lightsOn));
    tool('lights').textContent = lightsOn ? 'Lights on' : 'Lights off';
    const button = tool('ghost');
    button.setAttribute('aria-pressed', String(ghostMode !== 'off'));
    // A driver's name is text from a stranger: never markup.
    button.textContent = ghostLabel();
    button.title = 'Ghost: off, my best on this device, or the stage record. G to change.';
    tool('steering').textContent = `Steering · ${STEERING_NAMES[steering]}`;
    tool('steering').title = 'How to steer: a wheel, tilting the phone, or two arrow pads.';
    tool('handbrake').setAttribute('aria-pressed', String(handbrakeShown));
    tool('handbrake').textContent = handbrakeShown ? 'Handbrake on' : 'Handbrake off';
    qualityEl.textContent = `Quality · ${QUALITY_NAMES[host.quality ?? qualityChoice]}`;
    qualityEl.title = host.quality ? 'How finely the stage is drawn: fixed while it is measured.' : 'How finely the stage is drawn. Auto picks for this device. Changes between runs.';
    lightEl.textContent = `Time of day · ${LIGHT_NAMES[host.light ?? lightChoice]}`;
    lightEl.title = host.light ? 'The time of day: fixed while it is measured.' : 'The time of day: Random picks one for each run. Changes between runs.';
    cameraEl.textContent = `Camera · ${CAMERA_NAMES[cameraMode]}`;
  };
  /** The road's height under a place, following the road from the start: the replay keeps no heights of its own. */
  const groundUnder = (): ((x: number, y: number) => number) => {
    const start = newTrial(stage).car;
    let near = locate(stage, start.x, start.y, 0).index;
    return (x, y) => {
      const at = locate(stage, x, y, near);
      near = at.index;
      return groundAt(stage.hazards, at.along);
    };
  };
  /** Fetch the stage record's replay. Only called while the record is the ghost picked. */
  function fetchRecord(): void {
    const ask = ++recordAsk;
    const id = current.def.id;
    if (!shared.record) {
      recordState = 'away';
      showTools();
      return;
    }
    if (!stageRecord) recordState = 'loading';
    showTools();
    shared.record().then(
      (run) => {
        if (ask !== recordAsk || id !== current.def.id) return;
        const ghostOf = run?.replay ? unpackReplay(run.replay, id, run.time, groundUnder()) : null;
        stageRecord = run && ghostOf ? { ghost: ghostOf, name: run.name } : null;
        recordState = stageRecord ? 'ready' : 'none';
        // A new record only takes the road before the clock starts: never in the middle of a run.
        if (ghostMode === 'record' && trial.phase === 'ready') racing = pickRacing();
        showTools();
      },
      (error: unknown) => {
        if (ask !== recordAsk || id !== current.def.id) return;
        console.warn('Could not fetch the stage record:', error);
        // A record already fetched is still good to race.
        if (!stageRecord) recordState = 'away';
        showTools();
      },
    );
  }
  const toggleGhost = (): void => {
    ghostMode = GHOST_MODES[(GHOST_MODES.indexOf(ghostMode) + 1) % GHOST_MODES.length]!;
    write(KEYS.ghostMode, ghostMode);
    racing = pickRacing();
    if (ghostMode === 'record') fetchRecord();
    showTools();
  };

  // --- The camera: C or the button goes round them, and the choice is kept on the device.
  const cameraEl = part<HTMLButtonElement>('[data-camera]');
  const cycleCamera = (): void => {
    cameraMode = nextCamera(cameraMode);
    write(KEYS.camera, cameraMode);
    // A cut, as on television: the chase camera takes up its new distance at once, and keeps its swing.
    chase = { ...chase, reach: newChase(trial.car, rigFor(cameraMode)).reach };
    showTools();
  };
  cameraEl.addEventListener('click', () => {
    cycleCamera();
    root.focus();
  });

  const pads: TouchPads | null = touch ? createTouchPads(root) : null;
  const tiltNow: Tilt = { beta: 0, gamma: 0, heard: false };
  const onTilt = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null) return;
    tiltNow.beta = e.beta;
    tiltNow.gamma = e.gamma;
    tiltNow.heard = true;
  };
  /** How far the screen is turned from the phone's own upright, in degrees. */
  const screenAngle = (): number => screen.orientation?.angle ?? Number((window as { orientation?: unknown }).orientation ?? 0);
  /** How the phone steers, and whether the handbrake lever is out. Both are kept on the device. */
  let steering: Steering = readSteering(read(KEYS.steering), read(KEYS.tilt));
  let handbrakeShown = read(KEYS.handbrake) === 'on';
  /** How finely the stage is drawn, kept on the device. A new level builds the stage again, so only between runs, as with the stages. */
  const qualityEl = tool('quality');
  let qualityChoice: QualityChoice = readQuality(read(KEYS.quality));
  const cycleQuality = (): void => {
    if (trial.phase === 'running' || host.quality) return;
    qualityChoice = nextQuality(qualityChoice);
    write(KEYS.quality, qualityChoice);
    const level = chosenLevel();
    if (level !== current.level) {
      scaling = newScaling();
      if (rebuild(current.def, level)) restart();
    }
    showTools();
  };
  /** The time of day, kept on the device. Only between runs, as with the quality: the stage is lit again at once. */
  const lightEl = tool('light');
  let lightChoice: LightChoice = readLightChoice(read(KEYS.light));
  const cycleLight = (): void => {
    if (trial.phase === 'running' || host.light) return;
    lightChoice = nextLight(lightChoice);
    write(KEYS.light, lightChoice);
    relight();
    showTools();
  };
  /** Whether the phone's tilt is being listened to: on Safari, only once a tap has asked for it. */
  let listening = false;
  const listen = (on: boolean): void => {
    listening = on;
    if (on) window.addEventListener('deviceorientation', onTilt);
    else window.removeEventListener('deviceorientation', onTilt);
  };
  const setSteering = (mode: Steering): void => {
    steering = mode;
    pads?.setSteering(mode);
    write(KEYS.steering, mode);
    showTools();
  };
  const toggleHandbrake = (): void => {
    handbrakeShown = !handbrakeShown;
    pads?.setHandbrake(handbrakeShown);
    write(KEYS.handbrake, handbrakeShown ? 'on' : 'off');
    showTools();
  };
  /** Safari asks the player first, and only from a tap. */
  const askForTilt = async (): Promise<boolean> => {
    const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    if (typeof ask !== 'function') return true;
    try {
      return (await ask.call(DeviceOrientationEvent)) === 'granted';
    } catch {
      return false;
    }
  };
  /** Start listening to the tilt, asking first where the browser wants that. Refused, the phone goes back to the wheel. */
  const startTilt = async (): Promise<void> => {
    if (listening) return;
    if (await askForTilt()) listen(true);
    else if (steering === 'tilt') setSteering('wheel');
  };
  /** The setting goes round the wheel, tilt and the arrow pads. */
  const cycleSteering = (): void => {
    const next = nextSteering(steering);
    setSteering(next);
    if (next === 'tilt') void startTilt();
    else listen(false);
  };
  const needsAsking = typeof (DeviceOrientationEvent as unknown as { requestPermission?: unknown }).requestPermission === 'function';
  if (touch) {
    pads?.setSteering(steering);
    pads?.setHandbrake(handbrakeShown);
    // Tilt is remembered. Where Safari must ask first, the first tap on the stage asks.
    if (steering === 'tilt' && !needsAsking) listen(true);
  }
  showTools();

  // --- A phone gets the whole screen, held sideways, if the browser allows it. Only a tap may ask.
  const fill = (): void => {
    if (touch && steering === 'tilt' && !listening) void startTilt();
    if (!touch || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    document.documentElement
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => undefined);
  };
  root.addEventListener('pointerdown', fill);

  part('.tools').addEventListener('click', (e) => {
    const name = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]')?.dataset.tool;
    if (name === 'ghost') toggleGhost();
    else if (name === 'lights') toggleLights();
    else if (name === 'steering') cycleSteering();
    else if (name === 'handbrake') toggleHandbrake();
    else if (name === 'quality') cycleQuality();
    else if (name === 'light') cycleLight();
    else if (name === 'sound') host.toggleSound();
    else if (name === 'again') {
      restart();
      openDrawer(false);
    }
    else if (name === 'leave') stop();
    if (name !== 'leave') root.focus();
  });

  // --- Keys
  const held = new Set<string>();
  const DRIVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);
  const STAGE_KEYS = STAGES.map((_, i) => `Digit${i + 1}`);
  const onKeyDown = (e: KeyboardEvent): void => {
    // While a name is being typed, the letters are letters.
    if (board.takesKey(e)) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const known = DRIVE_KEYS.has(e.code) || STAGE_KEYS.includes(e.code) || ['KeyR', 'KeyL', 'KeyM', 'KeyC', 'KeyV', 'KeyG', 'Escape', 'Enter'].includes(e.code);
    if (!known) return;
    // The page behind uses the same keys to turn its sheets.
    e.preventDefault();
    e.stopPropagation();
    if (DRIVE_KEYS.has(e.code)) held.add(e.code);
    else if (e.repeat) return;
    // Stuck off the road, R puts the car back on it; otherwise it starts the run again.
    else if (e.code === 'KeyR' && canReset(trial)) backOnRoad();
    else if (e.code === 'KeyR' || (e.code === 'Enter' && trial.phase === 'finished')) restart();
    else if (e.code === 'KeyL') toggleLights();
    else if (e.code === 'KeyM') host.toggleSound();
    else if (e.code === 'KeyC') cycleCamera();
    else if (e.code === 'KeyV') toggleVoice();
    else if (e.code === 'KeyG') toggleGhost();
    else if (STAGE_KEYS.includes(e.code)) pickStage(STAGES[STAGE_KEYS.indexOf(e.code)]!);
    else if (e.code === 'Escape') stop();
  };
  const onKeyUp = (e: KeyboardEvent): void => void held.delete(e.code);
  const letGo = (): void => {
    held.clear();
    pads?.release();
  };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', letGo);

  const down = (...codes: string[]) => codes.some((c) => held.has(c));
  /** A gamepad's controls, read once a frame (`gamepad.ts`); null without one. */
  let pad: ReturnType<typeof firstPad> = null;
  /** The scripted driver's last press of the throttle, so the engine sounds as it drives. */
  let driverThrottle = 0;
  const throttleHeld = (): boolean => driverThrottle > 0 || down('ArrowUp', 'KeyW') || (pads?.read().throttle ?? false) || (pad?.throttle ?? 0) > 0;
  const readInput = (dt: number): DriveInput => {
    if (host.driver) {
      const input = countdown(waited).held ? { throttle: 0, brake: 0, steer: 0 } : host.driver(stage, trial);
      steer = input.steer;
      driverThrottle = input.throttle;
      return input;
    }
    const keys = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0);
    const touched = pads?.read();
    pad = firstPad();
    if (keys === 0 && pad && pad.steer !== 0) {
      // The stick turns the wheel as far as it is pushed, like the drawn wheel.
      steer += (pad.steer - steer) * (1 - Math.exp(-dt * 16));
    } else if (steering === 'tilt' && touched && keys === 0 && tiltNow.heard) {
      // The phone is a wheel: follow it closely, but not every tremor.
      steer += (tiltSteer(tiltNow.beta, tiltNow.gamma, screenAngle()) - steer) * (1 - Math.exp(-dt * 14));
    } else if (keys === 0 && touched?.pads) {
      // The arrow pads are all or nothing, like the keys, so the wheel is eased the same way.
      steer = easeSteer(steer, touched.steer, dt);
    } else if (keys === 0 && touched) {
      // The drawn wheel turns as far as the thumb takes it, and springs back when let go.
      steer += (touched.steer - steer) * (1 - Math.exp(-dt * 16));
    } else {
      steer = easeSteer(steer, keys, dt);
    }
    // Until the count reaches Go the pedals do nothing, so the clock cannot start early.
    if (countdown(waited).held) return { throttle: 0, brake: 0, steer };
    const brake = down('ArrowDown', 'KeyS') || (touched?.brake ?? false);
    const handbrake = down('Space') || (touched?.handbrake ?? false);
    // A trigger is as far as it is pressed; a key or a pad is all the way.
    const keyThrottle = down('ArrowUp', 'KeyW') || (touched?.throttle ?? false);
    return {
      throttle: keyThrottle ? 1 : (pad?.throttle ?? 0),
      brake: brake ? 1 : (pad?.brake ?? 0),
      handbrake: handbrake ? 1 : (pad?.handbrake ?? 0),
      steer,
    };
  };
  /** The gear as the instruments last showed it, and when the phone last buzzed, so it does not buzz on and on. */
  let gearNow: number | 'R' = 1;
  let lastBuzz = 0;
  const feel = (now: number): void => {
    const gear = gearFor(carSpeeds(trial.car).forward);
    const ms = trial.phase === 'running' ? buzzFor(trial.event, gearNow, gear) : 0;
    gearNow = gear;
    if (!touch || !ms || now - lastBuzz < 0.15) return;
    lastBuzz = now;
    buzz(ms);
  };

  // --- Dust from the rear wheels, spray from the ford, and a cloud when the car hits something or lands
  const random = scatter(7);
  let owed = 0;
  const puff = (x: number, y: number, vx: number, vy: number, rise: number, wet: number): void => {
    if (dust.length >= world.mostDust) return;
    dust.push({ x, y, height: trial.height + 0.2, vx, vy, rise, age: 0, life: 0.9 + random() * 0.9, size: 0.9 + random() * 0.7, width: 0, fade: 0, wet });
  };
  /** A cloud thrown out all round the car. */
  const burst = (count: number, reach: number, wet: number): void => {
    for (let i = 0; i < count; i++) {
      const way = random() * Math.PI * 2;
      const pace = reach * (0.3 + random() * 0.7);
      puff(
        trial.car.x + Math.cos(way) * 0.9,
        trial.car.y + Math.sin(way) * 0.9,
        trial.car.vx * 0.3 + Math.cos(way) * pace,
        trial.car.vy * 0.3 + Math.sin(way) * pace,
        (wet ? 3 : 1) + random() * 2.5,
        wet,
      );
    }
  };
  const raiseDust = (dt: number): void => {
    const { forward, sideways } = carSpeeds(trial.car);
    const pace = Math.hypot(forward, sideways);
    // More dust the faster the car goes, and much more when it is sliding. None in the air; in the ford it is spray.
    // A lighter drawing keeps less dust, so it throws up less, and the trail is as long.
    const wet = trial.wet ? 1 : 0;
    const share = QUALITY[current.level].dustRate;
    owed += (pace > 2 && !trial.airborne ? (pace * 1.1 + Math.abs(sideways) * 6) * (wet ? 2.5 : 1) * share : 0) * dt;
    const cos = Math.cos(trial.car.heading);
    const sin = Math.sin(trial.car.heading);
    while (owed >= 1) {
      owed -= 1;
      const [ahead, right] = [WHEELS.rearZ * UNIT, (dust.length % 2 ? 1 : -1) * WHEELS.track * UNIT];
      puff(
        trial.car.x + ahead * cos - right * sin + (random() - 0.5) * 0.6,
        trial.car.y + ahead * sin + right * cos + (random() - 0.5) * 0.6,
        trial.car.vx * 0.12 + (random() - 0.5) * (wet ? 7 : 2),
        trial.car.vy * 0.12 + (random() - 0.5) * (wet ? 7 : 2),
        (wet ? 2.5 : 0.5) + random() * (wet ? 2.5 : 1.1),
        wet,
      );
    }
    let kept = 0;
    for (const d of dust) {
      d.age += dt;
      if (d.age >= d.life) continue;
      const t = d.age / d.life;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      // Dust hangs; water falls back.
      d.height = Math.max(0.05, d.height + d.rise * dt);
      if (d.wet) d.rise -= 7 * dt;
      d.vx *= 1 - 2 * dt;
      d.vy *= 1 - 2 * dt;
      d.width = d.size * (1 + t * 2.6);
      d.fade = (d.wet ? 0.6 : 0.4) * (1 - t);
      dust[kept++] = d;
    }
    dust.length = kept;
  };

  /** The body on its springs: the nose lifts under power and dips under braking, and it leans out of a turn. */
  const settleBody = (before: { forward: number; heading: number }, dt: number): void => {
    const { forward } = carSpeeds(trial.car);
    const push = (forward - before.forward) / dt;
    const turning = ((trial.car.heading - before.heading) / dt) * forward;
    const ease = 1 - Math.exp(-dt * 8);
    const limit = (v: number, most: number) => Math.min(most, Math.max(-most, v));
    dive += (limit(-push * 0.0014, 0.04) - dive) * ease;
    lean += (limit(-turning * 0.0016, 0.05) - lean) * ease;
    // The nose follows the slope of the road, and drops a little in the air.
    const slope = trial.airborne ? -0.05 : (groundAt(stage.hazards, trial.progress + 1.5) - groundAt(stage.hazards, trial.progress - 1.5)) / 3;
    tilt += (Math.atan(slope) - tilt) * ease;
    rolled += forward * dt;
  };

  /**
   * Where the ghost is now: on the run's clock, gone a little after it finishes. Once the player is over the
   * line the clock stops, and a ghost stood still on the road would only be in the way, so it goes too.
   */
  const ghostNow = () => (ghostMode !== 'off' && racing && !intro && trial.phase !== 'finished' && trial.time <= racing.time + GHOST_LINGER ? ghostAt(racing, trial.time) : null);

  /** Draws the stage, and says where the camera stood: the sound is heard from there. */
  const draw = (): Ear => {
    const { forward } = carSpeeds(trial.car);
    const pitch = (calm ? 0 : dive) - tilt;
    const mode = cameraMode;
    const inCar = onBoard(mode);
    const view = inCar ? mountView(mode, trial.car, trial.height, pitch) : chaseView(chase, trial.car, rigFor(cameraMode));
    // The chase camera stands on the road behind the car, so a jump is seen from the ground. One on the car rides with it.
    let eye = inCar ? view.eye : { ...view.eye, height: view.eye.height + groundAt(stage.hazards, trial.progress - chase.reach) };
    let target = inCar ? view.target : { ...view.target, height: view.target.height + trial.height * 0.8 };
    let fov = inCar ? mountFov(mode, forward, calm) : chaseFov(forward, calm);
    let shift: readonly [number, number] | undefined;
    if (intro) {
      // On the way in the camera swings from where the drawing had it, round the car, to where it will be for the run.
      const share = swung(intro.time);
      ({ eye, target } = viewOf(trial.car, blendOrbit(intro.from, orbitOf(trial.car, { eye, target }), share)));
      fov = intro.fov + (fov - intro.fov) * share;
      shift = [intro.shift[0] * (1 - share), intro.shift[1] * (1 - share)];
    }
    if (shake > 0.01 && !calm) {
      // A jolt: the camera knocked about, more at first.
      const jolt = () => (random() - 0.5) * shake * 0.45;
      eye = { x: eye.x + jolt(), y: eye.y + jolt(), height: eye.height + jolt() };
      target = { x: target.x + jolt(), y: target.y + jolt(), height: target.height + jolt() * 0.5 };
    }
    world.draw({
      car: trial.car,
      steer,
      rolled,
      dive: pitch,
      lean: calm ? 0 : lean,
      lift: trial.height,
      air: trial.airborne ? Math.max(0, trial.height - groundAt(stage.hazards, trial.progress)) : 0,
      // The animals keep the stage's own clock, which a penalty does not move on.
      animals: creaturesAt(stage, worldTime(trial), trial.woke, trial.knocked),
      lamps: lampStrength(light, lightsOn),
      braking,
      eye,
      target,
      fov,
      camera: cameraMode,
      shift,
      dust,
      ghost: ghostNow(),
    });
    return { eye, target };
  };

  /** An animal knocked aside: a cloud, a jolt, a buzz (in `feel`), the co-driver, and the penalty in the middle of the screen. */
  const onHit = (): void => {
    const hit = trial.knocked[trial.knocked.length - 1];
    if (!hit) return;
    burst(30, 6, 0);
    shake = 1;
    // The body takes the blow: the nose dips, more for a big animal.
    dive += 0.08 * HIT.cost[hit.kind];
    voice.say('Pole sana!', { urgent: true });
    setText(paceSaid, 'Pole sana!');
    if (trial.phase !== 'running') return;
    setText(sectorName, 'Penalty');
    setText(sectorTime, `+${HIT.penalty} s`);
    setText(sectorGapEl, 'Pole sana!');
    sectorEl.classList.remove('ahead');
    sectorEl.classList.add('behind');
    sectorEl.hidden = true;
    void sectorEl.offsetWidth;
    sectorEl.hidden = false;
    flash = SECTOR_FLASH;
  };

  const setText = (el: HTMLElement, text: string): void => {
    if (el.textContent !== text) el.textContent = text;
  };

  /**
   * The sector rows under the clock: each sector's time as it is done, green if quicker than the same
   * sector of the best run and red if slower. The one just done also flashes up in the middle.
   */
  const showSplits = (): void => {
    const done = sectorTimes(trial.splits, trial.phase === 'finished' ? trial.time : null);
    if (shownSplits === done.length) return;
    const fresh = shownSplits >= 0 && done.length > shownSplits;
    shownSplits = done.length;
    splitRows.forEach((row, i) => {
      const [time, gapEl] = [row.querySelector('u')!, row.querySelector('em')!];
      const sector = done[i];
      const gap = sector === undefined ? null : sectorGap(rival, i, sector);
      time.textContent = sector === undefined ? '–' : formatTime(sector);
      gapEl.textContent = gap === null ? '' : formatGap(gap);
      // With no best run yet, a sector is the best so far.
      const quicker = sector !== undefined && (gap === null || gap < 0);
      row.classList.toggle('ahead', quicker);
      row.classList.toggle('behind', sector !== undefined && !quicker);
      row.classList.toggle('flash', fresh && i === done.length - 1);
    });
    const last = done.length - 1;
    // On the finish the end screen takes the middle; the row still flashes.
    if (!fresh || last < 0 || trial.phase === 'finished') return;
    const gap = sectorGap(rival, last, done[last]!);
    setText(sectorName, `Sector ${last + 1}`);
    setText(sectorTime, formatTime(done[last]!));
    setText(sectorGapEl, gap === null ? 'Best so far' : formatGap(gap));
    sectorEl.classList.toggle('ahead', gap === null || gap < 0);
    sectorEl.classList.toggle('behind', gap !== null && gap >= 0);
    // Restart the flash even if the last one is still up.
    sectorEl.hidden = true;
    void sectorEl.offsetWidth;
    sectorEl.hidden = false;
    flash = SECTOR_FLASH;
  };

  /** The calls at the top: the next one large, the one after it smaller beside it. */
  const noteHtml = (note: Note): string => {
    const words = caption(note.sign);
    return `<div class="icons">${signSvg(note.sign)}${cautionSvg(note.sign.caution, tone(note.sign))}</div>${words ? `<span>${words}</span>` : ''}`;
  };
  /**
   * Chrome builds each way it paints the first time a page needs it, in its graphics process, and the stage
   * waits for it: in a fresh Chrome, the first call to come up with a call after it held the stage up for 100
   * to 450 ms. So before the run the calls are painted where they go, under the stage, where they are not
   * seen: the fullest call there is (its sign, its caution and its words), alone and with a call after it.
   * The calls are centred by moving them back half their width, so they land on whole pixels or halfway
   * between as that width falls, and Chrome paints the two differently: each is painted both ways. Taken
   * away once the run starts.
   */
  const warmCalls = (): void => {
    for (const panel of warm) panel.remove();
    const fullest = notes.map(noteHtml).reduce((a, b) => (b.length > a.length ? b : a), '');
    const calls = [`<div class="note now">${fullest}</div>`, `<div class="note now">${fullest}</div><div class="note then">${fullest}</div>`];
    warm = calls.flatMap((html) =>
      [0, 0.5].map((shift) => {
        const panel = document.createElement('div');
        panel.className = 'pace warm';
        panel.setAttribute('aria-hidden', 'true');
        panel.style.transform = `translateX(calc(-50% + ${shift}px))`;
        panel.innerHTML = html;
        return panel;
      }),
    );
    root.append(...warm);
  };
  warmCalls();
  const showCalls = (): void => {
    const shown = trial.phase === 'running' && !wrong.shown ? shownAt(notes, trial.progress) : null;
    const key = shown ? `${shown.now}:${shown.then}` : '';
    if (key === shownCalls) return;
    shownCalls = key;
    paceEl.hidden = shown === null;
    if (!shown) return;
    const now = notes[shown.now]!;
    paceNow.innerHTML = noteHtml(now);
    paceNow.setAttribute('aria-label', now.say);
    const then = shown.then === null ? null : notes[shown.then]!;
    paceThen.innerHTML = then ? noteHtml(then) : '';
    paceThen.hidden = then === null;
  };

  /** Rev meter, gear and speed in the corner, and the car on the minimap. */
  const showInstruments = (): void => {
    const { forward } = carSpeeds(trial.car);
    needle.setAttribute('transform', `rotate(${needleAngle(revs).toFixed(1)} ${DIAL.cx} ${DIAL.cy})`);
    revsEl.classList.toggle('over', revs >= 6500);
    setText(gearEl, String(gearFor(forward)));
    setText(speedEl, String(kmh(forward)));
    const [mx, my] = map.project(trial.car.x, trial.car.y);
    mapCar?.setAttribute('cx', mx.toFixed(1));
    mapCar?.setAttribute('cy', my.toFixed(1));
  };

  /** The co-driver: say each call in time for the car's speed, and say so if the car is going the wrong way. */
  const speak = (dt: number): void => {
    if (trial.phase !== 'running') return;
    const { forward } = carSpeeds(trial.car);
    const turned = stepWrongWay(wrong, angleToRoad(stage, trial.progress, trial.car.heading), dt);
    wrong = turned;
    // Each wrong-way call cuts off whatever is being said. Once the car faces the right way the last one is cut
    // short too, and the pace notes take up again from where the car is.
    if (turned.call) {
      voice.say(turned.call, { urgent: true });
      setText(paceSaid, turned.call);
    }
    if (turned.cleared) voice.hush();
    wrongEl.hidden = !wrong.shown;
    if (wrong.shown) return;
    voice.tick();
    const calls = dueCalls(notes, nextCall, trial.progress, forward, voice.delay);
    nextCall = calls.next;
    if (!calls.due.length) return;
    const line = joinCalls(calls.due);
    // Checked again as the line waits and plays, against where the car is then.
    const at = calls.due[0]!.at;
    voice.say(line, { fresh: (delay) => trial.phase === 'running' && !isStale(at, trial.progress, carSpeeds(trial.car).forward, delay) });
    setText(paceSaid, line);
  };

  const showReadouts = (): void => {
    timeEl.textContent = formatTime(trial.time);
    penaltyEl.hidden = trial.penalty === 0;
    setText(penaltyEl, trial.penalty ? `Incl. +${trial.penalty} s penalty` : '');
    wayEl.style.width = `${(Math.min(1, Math.max(0, (trial.progress - stage.startAt) / (stage.finishAt - stage.startAt))) * 100).toFixed(1)}%`;
    showSplits();
    showCalls();
    showInstruments();
    if (trial.phase !== 'running') wrongEl.hidden = true;

    const { call, held: waiting } = countdown(waited);
    const finished = trial.phase === 'finished';
    root.classList.toggle('done', finished);
    let big = '';
    let small = '';
    if (finished) {
      big = formatTime(trial.time);
      small = board.note();
    } else if (waiting) {
      big = call ?? '';
      small = SKIES[light].dark && !lightsOn ? (touch ? 'Get ready · Lights are under Map · sectors' : 'Get ready · L for lights') : 'Get ready';
    } else if (trial.phase === 'ready') {
      big = 'Go';
      small = touch ? 'The clock starts when you press Go' : 'The clock starts when you press Up or W';
    } else if (call) {
      big = call;
    }
    callEl.hidden = big === '';
    root.classList.toggle('calling', big !== '');
    setText(callBig, big);
    setText(callSmall, small);
    callSmall.hidden = small === '';
    // The stages can be changed between runs: before the clock starts, and after the finish.
    stagesEl.hidden = trial.phase === 'running' || host.stageId !== undefined;
    const qualityFixed = trial.phase === 'running' || host.quality !== undefined;
    if (qualityEl.disabled !== qualityFixed) qualityEl.disabled = qualityFixed;
    const lightFixed = trial.phase === 'running' || host.light !== undefined;
    if (lightEl.disabled !== lightFixed) lightEl.disabled = lightFixed;
    resetEl.hidden = !canReset(trial);

    // The end screen: the medal, a line for the result, the times to beat, and the fan project note.
    const { targets } = medalTimes;
    const medal = finished ? medalFor(trial.time, targets) : null;
    for (const name of MEDALS) callBig.classList.toggle(name, medal === name);
    for (const el of medalEls) el.classList.toggle('won', el.dataset.medal === medal);
    verdictEl.hidden = targetsEl.hidden = credit.hidden = shareEl.hidden = !finished;
    if (finished) {
      const line = medal ? `${capital(medal)} · ${verdict(trial.time, targets)}` : verdict(trial.time, targets);
      setText(verdictEl, trial.penalty ? `${line} · ${trial.penalty} s of penalties` : line);
      setText(bestEl, best ? `Your best ${formatTime(best.time)}` : '');
    }
  };

  // --- The loop
  let running = true;
  let previous = performance.now();
  let bank = 0;
  let revs = host.engine.rpm;
  const frame = (now: number): void => {
    if (!running) return;
    const ms = now - previous;
    const dt = Math.min(0.05, ms / 1000);
    previous = now;
    // Held upright, the phone shows only the request to turn it, and the run waits.
    if (waitingForTurn()) {
      letGo();
      host.engine.throttle = false;
      host.engine.road = null;
      requestAnimationFrame(frame);
      return;
    }
    bank += dt;
    shake *= Math.exp(-dt * 6);
    if (intro) {
      // The way in: the car rolls up to the line as the stage comes through the sheet, and nothing is driven yet.
      intro.time += dt;
      const before = { forward: carSpeeds(trial.car).forward, heading: trial.car.heading };
      trial.car = introCar(stage, intro.time, intro.pace);
      settleBody(before, Math.max(dt, 1e-3));
      raiseDust(dt);
      world.setReveal(revealReach(intro.time), intro.at, farShown(intro.time));
      if (introDone(intro.time)) endIntro();
      bank = 0;
    }
    while (!intro && bank >= STEP) {
      bank -= STEP;
      const was = trial.phase;
      const before = { forward: carSpeeds(trial.car).forward, heading: trial.car.heading };
      waited += STEP;
      const input = readInput(STEP);
      braking = input.brake;
      stepTrial(stage, trial, input, STEP);
      if (warm.length && trial.phase === 'running') {
        for (const panel of warm) panel.remove();
        warm = [];
      }
      settleBody(before, STEP);
      chase = stepChase(chase, trial.car, STEP, rigFor(cameraMode));
      if (trial.event === 'splash') burst(60, 9, 1);
      else if (trial.event === 'knock') burst(26, 6, 0);
      else if (trial.event === 'hit') onHit();
      else if (trial.event === 'land') burst(34, 5, 0);
      else if (trial.event === 'scrape' && random() < 0.2) burst(1, 3, 0);
      else if ((trial.event === 'rattle' || trial.event === 'rumble') && random() < 0.25) burst(1, 2, 0);
      raiseDust(STEP);
      feel(now / 1000);
      if (was === 'running') record(recorder, trial.time, { ...trial.car, height: trial.height });
      if (was === 'running' && trial.phase === 'finished' && !host.driver) {
        // The medal times are set now, from the season's pace as it stood before this run went on the board.
        medalTimes = paceTargets(seasonTimes, current.def.targets);
        showTargets();
        prepareCard({ stage: current.def.name, time: trial.time, medal: medalFor(trial.time, medalTimes.targets), penalty: trial.penalty, plate: PLATE_WORD, season: SEASON });
        const run = finishGhost(recorder, current.def.id, trial.time);
        // The run goes to the shared board with its replay, so it can be raced if it becomes the record.
        board.finished(trial.time, run ? packReplay(run) : null);
        const kept = keepBest(best, { time: trial.time, splits: trial.splits });
        if (kept && kept !== best) write(KEYS.run(current.def.id), JSON.stringify(kept));
        best = kept;
        // The quickest run on this device becomes the ghost for the next.
        if (run && beatsGhost(ghost, run.time)) {
          ghost = run;
          write(KEYS.ghost(current.def.id), ghostText(run));
          showTools();
        }
      }
    }
    callForLights();
    speak(dt);
    flash = Math.max(0, flash - dt);
    if (!flash) sectorEl.hidden = true;
    // The engine goes quieter while the co-driver talks.
    const talking = voice.speaking;
    if (talking !== ducked) host.duckEngine?.((ducked = talking));
    // The engine's sound follows these.
    revs += (engineRpm(carSpeeds(trial.car).forward) - revs) * (1 - Math.exp(-dt * 12));
    host.engine.rpm = revs;
    host.engine.throttle = trial.phase === 'running' && throttleHeld();
    // Fewer pixels while frames come late, and back up once they stop. Not while measuring.
    if (!host.fixedScale) {
      const next = stepScaling(scaling, ms);
      if (next.scale !== scaling.scale) world.setScale(next.scale);
      scaling = next;
    }
    // The tyres are heard from where the camera now stands.
    host.engine.road = roadSoundOf(stage, trial, draw());
    showReadouts();
    host.onFrame?.(ms, world.stats(), trial);
    requestAnimationFrame(frame);
  };

  function stop(): void {
    if (!running) return;
    running = false;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('blur', letGo);
    window.removeEventListener('resize', resize);
    window.removeEventListener('deviceorientation', onTilt);
    scheme.removeEventListener('change', repaint);
    host.engine.throttle = false;
    host.engine.road = null;
    voice.dispose();
    if (ducked) host.duckEngine?.(false);
    if (document.fullscreenElement) {
      (screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.();
      document.exitFullscreen().catch(() => undefined);
    }
    root.remove();
    // The drawing's car comes back to its sheet.
    host.handoff?.giveBack();
    host.onExit();
  }

  // The stage goes on the page and its first frame is drawn in the same breath. It has to be on the page
  // first, because the time of day's colours are read from it.
  document.body.append(root);
  restart();
  const handoff = host.handoff;
  if (handoff) {
    rolled = handoff.rolled * UNIT;
    if (!calm) {
      // One shot from the drawing: the stage opens on the drawing's camera, with the sheet showing through.
      const start = introCar(stage, 0, handoff.speed * UNIT);
      intro = {
        time: 0,
        from: { eye: bearingInModel(handoff.eye, UNIT), target: bearingInModel(handoff.target, UNIT) },
        fov: handoff.fov,
        shift: handoff.shift,
        pace: handoff.speed * UNIT,
        at: { x: start.x, y: start.y },
      };
      trial.car = start;
      root.classList.add('intro');
      world.setReveal(0, intro.at, 0);
    }
  }
  draw();
  showReadouts();
  root.focus();
  // Started by a tap on the button, a phone may have the whole screen at once.
  fill();
  requestAnimationFrame((now) => {
    previous = now;
    frame(now);
  });

  return { stop };
}

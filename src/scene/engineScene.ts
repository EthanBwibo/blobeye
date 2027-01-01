import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CRANK_RADIUS,
  CYLINDERS,
  PULSE_DELAY,
  ROD_LENGTH,
  arrivalAngle,
  degreesSince,
  drawingRevsPerSecond,
  pistonPose,
  type EngineState,
  type HeaderMode,
} from '../engine/model';
import { CAR_CENTRE, ENGINE_BAY, WHEELS } from '../car/model';
import { DRIVE_OFF_SHEET, ENGINE_FIRST_SHEET, NARROW_WIDTH, SPECS_SHEET, cameraAt, cameraDistanceScale, diveDepth, narrowCentre, smoothstep, wideShift } from './camera';
import { createSiteCar } from './siteCar';
import { lightStudio } from './studio';
import { DRIVE, XRAY_LAYER, createDrivetrain } from './drivetrainScene';
import { createGlow } from './glow';
import { boxUv, finish } from './surfaces';
import { CAR_SCALE, PART_NAMES, PART_TAGS, createEngineParts, tagShown, type EnginePart } from './engineParts';
import { levelFor } from '../game/quality';
import type { Handoff } from './handoff';

export interface EngineScene {
  /** Draw one frame. `sheet` is the scroll position in sheets of the story; `xray` is how far the X-ray has come on, 0 to 1. */
  render(dt: number, sheet: number, xray?: number): void;
  setHeaders(mode: HeaderMode): void;
  /**
   * `clear` is the share of a narrow screen left above the notes, and `notesRight` how far across a wide one the
   * notes reach, in pixels. Omit either to keep its last value.
   */
  resize(clear?: number | null, notesRight?: number | null): void;
  applyTheme(): void;
  /** Hold the car at a fixed angle (radians) instead of the slow hero turn. `null` lets it turn again. */
  holdTurn(angle: number | null): void;
  /** True once the car has driven off the Safari sheet. Never true with reduced motion, where it stays parked. */
  readonly carGone: boolean;
  /** True once the car has turned away on the Safari sheet and begun to pull off. Never true with reduced motion. */
  readonly carLeaving: boolean;
  /**
   * Take the car out of the drawing and hand the Safari stage the shot, with where the camera stood, so the
   * stage's own car can pick it up in the same place. Null if it is already handed over.
   */
  lendCar(): Handoff | null;
  /** Bring the car back and keep it parked until the visitor scrolls back above the Safari sheet. */
  park(): void;
  /** Which cylinders are on their power stroke right now, for the HTML labels. */
  readonly firing: boolean[];
}

export interface SceneLabels {
  cylinders: HTMLElement[];
  front: HTMLElement;
  /** Shown over the car's place until its model has come, or if it cannot be had. */
  loading: HTMLElement;
  /** A name for each part of the drivetrain, in the order of `DRIVETRAIN`. Empty where there is no X-ray sheet. */
  parts: HTMLElement[];
  /** The front's and the rear's share of the drive, on the X-ray's torque flow, in the order of `SPLIT_TAGS`. */
  splits: HTMLElement[];
  /** A name for each of the engine's breathing and timing parts, keyed as in `PART_TAGS`. */
  engineParts: Record<EnginePart, HTMLElement>;
}

const HEAD_X = 1.95;

export function createEngineScene(
  canvas: HTMLCanvasElement,
  state: EngineState,
  labels: SceneLabels,
  reducedMotion: boolean,
): EngineScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  // The firing flashes and the pulses glow, except on a device that says it is a weak one (as the game's lite level).
  const weak = levelFor('auto', { memory: (navigator as { deviceMemory?: number }).deviceMemory, cores: navigator.hardwareConcurrency }) === 'lite';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(cameraAt(0).fov, 1, 0.5, 400);

  // The moving parts are lit metal with the drawing's ink edges on them; the casing is a see-through ghost, so
  // they show. Each finish's grain is about a tenth of the width of a piston.
  const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  const metal = (roughness: number) => new THREE.MeshStandardMaterial({ ...offset, metalness: 1, roughness });
  const mat = {
    /** The pistons. */
    alloy: finish(metal(0.42), 'cast', 1.2, 0.06),
    /** The rods, the crankshaft and the bolts. */
    steel: finish(metal(0.3), 'brushed', 1.2, 0.05),
    /** The rocker covers, and the headers, rougher with heat. */
    casting: finish(metal(0.6), 'cast', 1.2, 0.1),
    pipe: finish(metal(0.5), 'brushed', 1.2, 0.05),
    ghost: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }),
    line: new THREE.LineBasicMaterial(),
    soft: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.45 }),
    hull: new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
    /** The crank pins and the collector, picked out in gold as the drawing always had them. */
    gold: finish(metal(0.32), 'cast', 1.2, 0.05),
    fire: new THREE.MeshBasicMaterial(),
  };

  const carCentre = new THREE.Vector3(...CAR_CENTRE).sub(new THREE.Vector3(...ENGINE_BAY)).multiplyScalar(CAR_SCALE);

  // `rig` turns the car and engine together about the middle of the car.
  const rig = new THREE.Group();
  rig.position.copy(carCentre);
  const world = new THREE.Group();
  world.position.copy(carCentre).negate();
  rig.add(world);
  scene.add(rig);

  const engine = new THREE.Group();
  world.add(engine);

  const car = createSiteCar(reducedMotion);
  car.group.scale.setScalar(CAR_SCALE);
  car.group.position.set(...ENGINE_BAY).multiplyScalar(-CAR_SCALE);
  world.add(car.group);

  // The drivetrain for the X-ray sheet, in the car's units and place.
  const drivetrain = createDrivetrain(reducedMotion);
  drivetrain.group.scale.copy(car.group.scale);
  drivetrain.group.position.copy(car.group.position);
  world.add(drivetrain.group);

  function part(
    geometry: THREE.BufferGeometry,
    fill: THREE.Material,
    line: THREE.LineBasicMaterial | null,
    parent: THREE.Object3D = engine,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, fill);
    if (line) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), line));
    parent.add(mesh);
    return mesh;
  }
  const alongX = (r: number, len: number, seg = 32, open = false) =>
    new THREE.CylinderGeometry(r, r, len, seg, 1, open).rotateZ(Math.PI / 2);
  const alongZ = (r: number, len: number, seg = 24) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);

  // Crankcase, barrels, pistons, rods
  part(new THREE.BoxGeometry(1.0, 1.5, 2.3), mat.ghost, mat.soft);
  const pistons: THREE.Mesh[] = [];
  const rods: THREE.Mesh[] = [];
  const flashes: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = [];
  for (const c of CYLINDERS) {
    part(alongX(0.46, 1.16, 40, true), mat.ghost, mat.line).position.set(c.side * 1.2, 0, c.z);

    const piston = part(alongX(0.42, 0.42), mat.alloy, mat.line);
    piston.position.z = c.z;
    const ring = new THREE.LineSegments(new THREE.EdgesGeometry(alongX(0.425, 0.02, 32, true)), mat.line);
    ring.position.x = c.side * 0.12;
    piston.add(ring);
    pistons.push(piston);

    const rod = part(new THREE.BoxGeometry(ROD_LENGTH, 0.11, 0.1), mat.steel, mat.line);
    rod.position.z = c.z;
    rods.push(rod);

    const flash = new THREE.Mesh(
      new THREE.CircleGeometry(0.44, 32),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    flash.rotation.y = Math.PI / 2;
    flash.position.set(c.side * 1.76, 0, c.z);
    engine.add(flash);
    flashes.push(flash);
  }

  // Cylinder heads and rocker covers
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.44, 1.25, 2.2), mat.ghost, mat.line).position.set(side * 2.0, 0, 0);
    part(new THREE.BoxGeometry(0.2, 1.02, 2.0), mat.casting, mat.line).position.set(side * 2.32, 0, 0);
    for (let i = 0; i < 4; i++) {
      part(alongX(0.05, 0.06, 10), mat.steel, mat.line).position.set(
        side * 2.44,
        i < 2 ? 0.38 : -0.38,
        i % 2 ? 0.8 : -0.8,
      );
    }
  }

  // Crankshaft
  const crank = new THREE.Group();
  engine.add(crank);
  part(alongZ(0.12, 2.9), mat.steel, mat.line, crank);
  for (const z of [0.92, 0.6, 0.28, -0.28, -0.6, -0.92]) {
    part(alongZ(0.4, 0.05, 28), mat.steel, mat.line, crank).position.z = z;
  }
  for (const c of CYLINDERS) {
    part(alongZ(0.09, 0.26, 16), mat.gold, mat.line, crank).position.set(
      CRANK_RADIUS * Math.cos(c.pinOffset),
      CRANK_RADIUS * Math.sin(c.pinOffset),
      c.z,
    );
  }
  part(alongZ(0.34, 0.14, 28), mat.steel, mat.line, crank).position.z = 1.42;
  part(new THREE.BoxGeometry(0.08, 0.2, 0.16), mat.gold, mat.line, crank).position.set(0, 0.26, 1.42);

  // Exhaust headers: two layouts, one visible at a time.
  // Routing is simplified. In "unequal" the left bank crosses under the engine
  // to a collector on the right, so its pulses travel further.
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const curve = (points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
  const collectorAt: Record<HeaderMode, THREE.Vector3> = { unequal: v(-1.5, -1.35, -1.0), equal: v(0, -1.62, -1.0) };
  const pipes: Record<HeaderMode, THREE.Group> = { unequal: new THREE.Group(), equal: new THREE.Group() };
  const runs: Record<HeaderMode, THREE.CatmullRomCurve3[]> = { unequal: [], equal: [] };
  engine.add(pipes.unequal, pipes.equal);

  function tube(path: THREE.Curve<THREE.Vector3>, group: THREE.Group, radius = 0.09): void {
    group.add(new THREE.Mesh(new THREE.TubeGeometry(path, 56, radius, 10), mat.pipe));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(path, 56, radius + 0.018, 10), mat.hull));
  }
  for (const c of CYLINDERS) {
    const port = v(c.side * HEAD_X, -0.62, c.z);
    const cu = collectorAt.unequal;
    const unequal =
      c.side < 0
        ? curve([port, v(-1.95, -1.1, c.z), v(-1.8, -1.32, (c.z - 1.0) / 2), cu])
        : curve([
            port,
            v(1.95, -1.15, c.z),
            v(1.7, -1.42, (c.z - 1.1) / 2),
            v(1.15, -1.5, -1.2),
            v(0, -1.58, -1.45),
            v(-1.0, -1.48, -1.3),
            cu,
          ]);
    const equal = curve([
      port,
      v(c.side * 1.95, -1.15, c.z),
      v(c.side * 1.2, -1.5, c.z * 0.5 - 0.3),
      v(c.side * 0.45, -1.62, -0.75),
      collectorAt.equal,
    ]);
    runs.unequal.push(unequal);
    runs.equal.push(equal);
    tube(unequal, pipes.unequal);
    tube(equal, pipes.equal);
  }
  tube(curve([collectorAt.unequal, v(-1.5, -1.3, -1.6), v(-1.45, -1.25, -2.7)]), pipes.unequal, 0.13);
  tube(curve([collectorAt.equal, v(0, -1.58, -1.7), v(0, -1.5, -2.7)]), pipes.equal, 0.13);

  const collector = part(new THREE.SphereGeometry(0.2, 20, 14), mat.gold, null);

  // The turbo, the intercooler, the intake manifold and the timing belt cover.
  engine.add(createEngineParts(mat).group);
  const pulses = CYLINDERS.map(() => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), mat.fire);
    m.visible = false;
    engine.add(m);
    return m;
  });

  // The glow is drawn into half-float pictures, which a few graphics chips cannot draw into: there it is left off.
  const halfFloat = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
  const glow = weak || !halfFloat ? null : createGlow(renderer, [...flashes, ...pulses]);

  function setHeaders(mode: HeaderMode): void {
    pipes.unequal.visible = mode === 'unequal';
    pipes.equal.visible = mode === 'equal';
    collector.position.copy(collectorAt[mode]);
  }

  function applyTheme(): void {
    const css = getComputedStyle(document.documentElement);
    const token = (name: string) => new THREE.Color(css.getPropertyValue(name).trim());
    const ink = token('--ink');
    const metalTone = token('--metal');
    mat.alloy.color = metalTone.clone();
    mat.steel.color = metalTone.clone().multiplyScalar(0.85);
    mat.casting.color = metalTone.clone().multiplyScalar(0.55);
    mat.pipe.color = metalTone.clone().multiplyScalar(0.7);
    mat.ghost.color = ink;
    mat.line.color = ink;
    mat.soft.color = ink;
    mat.hull.color = ink;
    mat.gold.color = token('--gold');
    car.applyTheme(token);
    drivetrain.applyTheme(token);
    mat.fire.color = token('--fire');
    for (const f of flashes) f.material.color = token('--fire');
  }

  // Camera
  let width = 1;
  let height = 1;
  let narrow = false;
  let clearAbove = 0.56;
  let notesEdge = 0;
  const pointer = { x: 0, y: 0 };
  const first = cameraAt(0);
  const cam = { position: v(...first.position), target: v(...first.target), fov: first.fov };
  const want = { position: v(0, 0, 0), target: v(0, 0, 0) };
  const scratch = v(0, 0, 0);

  function resize(clear?: number | null, notesRight?: number | null): void {
    if (clear != null) clearAbove = clear;
    if (notesRight != null) notesEdge = notesRight;
    width = window.innerWidth;
    height = window.innerHeight;
    narrow = width <= NARROW_WIDTH;
    renderer.setSize(width, height, false);
    glow?.resize();
    camera.aspect = width / height;
    // Shift the picture off-centre so the engine sits clear of the notes.
    if (narrow) camera.setViewOffset(width, height, 0, height * (0.5 - narrowCentre(clearAbove)), width, height);
    else camera.setViewOffset(width, height, -wideShift(width, notesEdge), height * 0.04, width, height);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / width - 0.5;
    pointer.y = e.clientY / height - 0.5;
  });

  function place(el: HTMLElement, x: number, y: number, z: number, show = true): void {
    scratch.set(x, y, z);
    pin(el, show);
  }
  /** Put a label where the point in `scratch` falls on the screen. */
  function pin(el: HTMLElement, show: boolean): void {
    scratch.project(camera);
    const px = (scratch.x * 0.5 + 0.5) * width;
    const py = (-scratch.y * 0.5 + 0.5) * height;
    el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%)`;
    el.style.visibility = show && scratch.z < 1 ? 'visible' : 'hidden';
  }

  const firing = [false, false, false, false];
  let sway = 0;
  let turn = 0;
  let heldTurn: number | null = null;
  /** Seconds since the visitor arrived on the Safari sheet, where the car turns away and drives off. */
  let leaving = 0;
  let carGone = false;
  let carLeaving = false;
  let parked = false;
  /** How fast the car is pulling away and how far it has gone, in the drawing's units; and whether the stage has taken over from it. */
  let pace = 0;
  let travelled = 0;
  let lent = false;
  /** How far the X-ray's wheels have turned, driven by the revs, as a distance rolled in the car's units. */
  let xrayRolled = 0;
  /** The car is out of the picture once it has gone this far. */
  const OUT_OF_SIGHT = 45;
  /**
   * The car's swing on the opening sheet, in radians: the heading it swings about, turned to show more of its side
   * than the other whole-car sheets do, how far either way it goes, how fast the swing goes round, and how much
   * further back the camera stands for it on a phone. The car comes back to `about` on the Safari sheet, before it leaves.
   */
  const HERO_SWING = { about: -0.28, reach: 0.12, speed: 0.22, narrowRoom: 0.16 };
  /**
   * On a phone, how much further back the camera stands for the X-ray, where the car and its labels are wider than
   * the engine, and how far it slides towards the nose, so the labels out past the nose stay on the screen.
   */
  const XRAY_NARROW = { room: 0.12, slide: 1.1 };
  /**
   * The angle the car turns to before it leaves, and how it gathers speed. From `HERO_SWING.about` it turns to its
   * left, showing its side, and drives straight away from the camera: never round through head on.
   */
  const AWAY_ANGLE = -2.4;
  const TURN_TIME = 1.4;
  const PULL_AWAY = 9;
  const range = (x: number, from: number, to: number) => smoothstep(Math.min(1, Math.max(0, (x - from) / (to - from))));

  function render(dt: number, sheet: number, xray = 0): void {
    // Camera: blend between the two nearest keys
    const view = cameraAt(sheet, xray);
    want.position.set(...view.position);
    want.target.set(...view.target);
    // On a phone the opening sheet's car, turned to show its side, is longer across than the engine: stand back a little.
    // The X-ray's car, side on with its labels, is wider still.
    const room = narrow ? 1 + HERO_SWING.narrowRoom * (1 - range(sheet, 0, 0.3)) * (1 - xray) + XRAY_NARROW.room * xray : 1;
    want.position.sub(want.target).multiplyScalar(cameraDistanceScale(camera.aspect, narrow, clearAbove) * room).add(want.target);
    if (narrow && xray > 0) {
      // Slide to the camera's left, which on the X-ray is towards the car's nose.
      scratch.subVectors(want.target, want.position).cross(camera.up).setLength(XRAY_NARROW.slide * xray);
      want.position.sub(scratch);
      want.target.sub(scratch);
    }

    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5);
    cam.position.lerp(want.position, ease);
    cam.target.lerp(want.target, ease);
    cam.fov += (view.fov - cam.fov) * ease;
    if (Math.abs(camera.fov - cam.fov) > 1e-4) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(cam.position);
    if (!reducedMotion) {
      camera.position.x += pointer.x * 0.5;
      camera.position.y -= pointer.y * 0.35;
    }
    camera.lookAt(cam.target);

    // Going in: the body turns to an X-ray as the camera rises over it, the engine shows through, and the X-ray
    // fades as the camera passes through it. Coming out is the same in reverse.
    const depth = diveDepth(sheet);
    car.step(dt);
    car.setOpacity(1 - range(depth, 0.7, 0.94));
    engine.visible = depth > 0.18;
    const showLabels = depth > 0.9;
    // The X-ray sheet: the paint goes, the body is left as its edges, and the drivetrain comes up inside it.
    car.setXray(Math.max(xray, range(depth, 0.15, 0.55)));
    // The parts are fetched once the car has come, or as soon as the X-ray starts, if that is sooner.
    if (xray > 0 || car.state !== 'loading') drivetrain.load();
    drivetrain.setOpacity(xray);
    if (xray > 0) {
      // The shafts, the wheels and the torque's flow go with the revs, in the drawing's slow motion.
      const revs = drawingRevsPerSecond(state.rpm, reducedMotion);
      drivetrain.step(dt, revs);
      if (!reducedMotion) xrayRolled += dt * revs * DRIVE.wheel * Math.PI * 2 * WHEELS.radius;
    }

    // The car swings slowly on the opening sheet, and comes round to face the camera as you scroll on.
    // It stops turning, and squares up, for the X-ray.
    // On the opening sheet the car swings gently either side of its front three-quarter view, never head on.
    if (!reducedMotion && sheet < 0.5 && xray === 0) turn = (turn + dt * HERO_SWING.speed) % (Math.PI * 2);
    const unwound = HERO_SWING.about + HERO_SWING.reach * Math.sin(turn);
    // On the Safari sheet, the last one, it turns away and drives off.
    // With reduced motion it turns and stays parked.
    const onLast = sheet > DRIVE_OFF_SHEET - 0.03;
    if (reducedMotion) leaving = onLast ? TURN_TIME : 0;
    else if (onLast) leaving += dt;
    else if (sheet < DRIVE_OFF_SHEET - 0.1) leaving = 0;
    if (parked) {
      leaving = 0;
      parked = sheet > DRIVE_OFF_SHEET - 0.1;
    }
    const driving = Math.max(0, leaving - TURN_TIME * 0.7);
    travelled = Math.min(90, 0.5 * PULL_AWAY * driving * driving);
    pace = travelled < 90 ? PULL_AWAY * driving : 0;
    carGone = travelled > OUT_OF_SIGHT;
    carLeaving = !reducedMotion && !parked && driving > 0.2;
    // On the way to the Safari sheet it comes round to the opening sheet's three-quarter view, then turns away from there.
    const poised = HERO_SWING.about * range(sheet, SPECS_SHEET, DRIVE_OFF_SHEET);
    const heading = sheet < ENGINE_FIRST_SHEET ? unwound * (1 - range(sheet, 0, 0.4)) * (1 - xray) : poised + (AWAY_ANGLE - poised) * range(leaving, 0, TURN_TIME);
    rig.rotation.y = heldTurn ?? heading;
    rig.position.set(carCentre.x + Math.sin(rig.rotation.y) * travelled, carCentre.y, carCentre.z + Math.cos(rig.rotation.y) * travelled);
    car.setRolled(travelled / CAR_SCALE + xrayRolled);

    // A slow sway on the engine's opening sheet only
    const intoEngine = sheet - ENGINE_FIRST_SHEET;
    if (!reducedMotion && Math.abs(intoEngine) < 0.5) sway += dt * 0.12;
    engine.rotation.y = Math.sin(sway) * 0.22 * Math.max(0, 1 - Math.abs(intoEngine) * 2);

    // Moving parts
    crank.rotation.z = (state.crank * Math.PI) / 180;
    const delay = PULSE_DELAY[state.mode];
    let collectorHit = false;
    CYLINDERS.forEach((c, n) => {
      const pose = pistonPose(c, state.crank);
      pistons[n]!.position.x = pose.wristX + c.side * 0.1;
      const rod = rods[n]!;
      rod.position.x = (pose.pinX + pose.wristX) / 2;
      rod.position.y = pose.pinY / 2;
      rod.rotation.z = Math.atan2(-pose.pinY, pose.wristX - pose.pinX);

      const since = degreesSince(state.crank, c.fireAt);
      firing[n] = since < 90;
      flashes[n]!.material.opacity = firing[n] ? 0.9 * (1 - since / 90) : 0;

      const travel = delay[c.n];
      const pulse = pulses[n]!;
      pulse.visible = since < travel;
      if (pulse.visible) pulse.position.copy(runs[state.mode][n]!.getPointAt(since / travel));
      if (degreesSince(state.crank, arrivalAngle(c, state.mode)) < 50) collectorHit = true;

      place(labels.cylinders[n]!, c.side * 2.75, 0.95, c.z, showLabels);
    });
    collector.scale.setScalar(collectorHit ? 1.5 : 1);
    place(labels.front, 0, -0.1, 2.35, showLabels);
    const waiting = car.state === 'loading' ? 'Rolling the car out…' : car.state === 'missing' ? 'The car is stuck in traffic. The engine came anyway.' : '';
    if (labels.loading.textContent !== waiting) labels.loading.textContent = waiting;
    scratch.copy(rig.position);
    pin(labels.loading, waiting !== '' && depth < 0.5);
    for (const name of PART_NAMES) {
      const tag = PART_TAGS[name];
      place(labels.engineParts[name], tag.at[0], tag.at[1], tag.at[2], showLabels && tagShown(tag, sheet));
    }

    if (!reducedMotion) {
      const shake = 0.012 * (1 + ((state.rpm - 850) / 6150) * 3);
      engine.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0);
    }

    renderer.render(scene, camera);

    // The drivetrain goes on last, over a clean depth buffer: it shows through the body but still sorts itself.
    if (drivetrain.group.visible) {
      renderer.autoClear = false;
      renderer.clearDepth();
      camera.layers.set(XRAY_LAYER);
      renderer.render(scene, camera);
      camera.layers.set(0);
      renderer.autoClear = true;
    }
    if (glow && engine.visible && (pulses.some((p) => p.visible) || flashes.some((f) => f.material.opacity > 0))) glow.render(camera);
    labels.parts.forEach((label, i) => {
      scratch.copy(drivetrain.labelPoints[i]!).applyMatrix4(drivetrain.group.matrixWorld);
      pin(label, xray > 0.75);
    });
    labels.splits.forEach((label, i) => {
      scratch.copy(drivetrain.splitPoints[i]!).applyMatrix4(drivetrain.group.matrixWorld);
      pin(label, xray > 0.75);
    });
  }

  function lendCar(): Handoff | null {
    if (lent) return null;
    lent = true;
    rig.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const into = car.group.matrixWorld.clone().invert();
    const eye = camera.position.clone().applyMatrix4(into);
    const target = cam.target.clone().applyMatrix4(into);
    const view = camera.view;
    const shift: [number, number] = view?.enabled ? [view.offsetX / view.fullWidth, view.offsetY / view.fullHeight] : [0, 0];
    world.remove(car.group);
    // Draw the sheet once without it: the stage's own drawing goes over this one, and it is see-through at first.
    renderer.render(scene, camera);
    return {
      eye: [eye.x, eye.y, eye.z],
      target: [target.x, target.y, target.z],
      fov: camera.fov,
      shift,
      speed: pace / CAR_SCALE,
      rolled: travelled / CAR_SCALE,
      giveBack() {
        if (!lent) return;
        lent = false;
        world.add(car.group);
      },
    };
  }

  boxUv(engine, 1);
  setHeaders(state.mode);
  lightStudio(renderer, scene);
  // The car reflects a bright room of softboxes, made in code, rather than the dim studio the engine reflects: its
  // clearcoat, glass and chrome pick up long highlights, as a car in a showroom does.
  const room = new THREE.PMREMGenerator(renderer);
  car.setEnvironment(room.fromScene(new RoomEnvironment(), 0.04).texture);
  room.dispose();
  applyTheme();
  resize();

  return {
    render,
    setHeaders,
    resize,
    applyTheme,
    firing,
    holdTurn: (angle) => void (heldTurn = angle),
    get carGone() {
      return carGone;
    },
    get carLeaving() {
      return carLeaving;
    },
    lendCar,
    park: () => void (parked = true),
  };
}

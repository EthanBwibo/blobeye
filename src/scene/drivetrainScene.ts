import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CENTRE_DIFF,
  DRIVETRAIN,
  ENGINE,
  FLOWS,
  FRONT_DIFF,
  GEARBOX,
  HALF_SHAFTS,
  PROP_SHAFT,
  REAR_DIFF,
  SPLIT_TAGS,
  TURBO,
  type Bar,
  type Fitted,
  type PartModel,
} from '../car/drivetrain';

/** The drivetrain is drawn in a pass of its own, over the car, so the body never hides it. */
export const XRAY_LAYER = 1;

/** The parts' models, made by `scripts/xray-assets.mjs`. Fetched only when `load` is first called. */
const URL = `${import.meta.env.BASE_URL}xray/drivetrain.glb`;
/** How long the parts take to fade in once they have come, in seconds. */
const ARRIVAL = 0.6;
/** How sharp a fold must be, in radians, to be drawn as an edge rather than smoothed over. */
const CREASE = 0.6;
/**
 * How the drive moves on the drawing, for each revolution a second of the drawing's crank: the shafts' turns
 * (the prop shaft turns with the gearbox's output, the wheels and half shafts slower, through the final drive),
 * and how fast the torque's glow runs along, in the car's units a second, above what it runs at standing still.
 */
export const DRIVE = { propShaft: 0.8, wheel: 0.22, flowBase: 5, flowPerRev: 7 } as const;
/** The torque's glow: its dashes' spacing along the way, in the car's units, and the tube's radius for a share of the drive. */
const FLOW = { spacing: 5.5, radius: (share: number) => 0.15 + 0.8 * share } as const;

export interface Drivetrain {
  /** In the car's units and axes. The caller scales and places it exactly as it does the car. */
  group: THREE.Group;
  /** Where each part's name goes, in the group's own units, in the order of `DRIVETRAIN`. */
  labelPoints: THREE.Vector3[];
  /** Where each share of the drive is named, in the order of `SPLIT_TAGS`. */
  splitPoints: THREE.Vector3[];
  /** Fetch the parts' models, once; until they come the casing and the torque's flow are drawn alone. */
  load(): void;
  /** 0 hides it, 1 is solid. */
  setOpacity(opacity: number): void;
  /** Move on by `dt` seconds with the drawing's crank turning `revs` times a second: the shafts turn and the torque flows. */
  step(dt: number, revs: number): void;
  applyTheme(token: (name: string) => THREE.Color): void;
}

/**
 * A see-through shell, strong only where it turns away from the eye, as the body's X-ray is: here, the gearbox's
 * casing, so the differentials inside show.
 */
function shellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, opacity: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 place = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = -place.xyz;
        gl_Position = projectionMatrix * place;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float opacity;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
        gl_FragColor = vec4(color, opacity * (0.02 + 0.55 * pow(edge, 3.0)));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * The torque's glow along one stretch of the way: dashes running from the engine outwards, brightest down the
 * middle of the tube. `start` is how far along the whole way from the engine this stretch begins, so the dashes
 * run on from one stretch into the next.
 */
function flowMaterial(shared: { color: THREE.IUniform<THREE.Color>; opacity: THREE.IUniform<number>; phase: THREE.IUniform<number> }, start: number, length: number, share: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, start: { value: start }, span: { value: length }, share: { value: share } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 place = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = -place.xyz;
        gl_Position = projectionMatrix * place;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float opacity;
      uniform float phase;
      uniform float start;
      uniform float span;
      uniform float share;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float f = fract((start + vUv.x * span - phase) / ${FLOW.spacing.toFixed(2)});
        float dash = smoothstep(0.0, 0.18, f) * (1.0 - smoothstep(0.3, 0.7, f));
        float core = pow(abs(dot(normalize(vNormal), normalize(vView))), 1.4);
        float alpha = opacity * core * (0.12 + 0.88 * dash) * (0.5 + 0.5 * share);
        gl_FragColor = vec4(mix(color, vec3(1.0, 0.93, 0.8), 0.45 * dash * core), alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
}

/** A model's pieces, one for each look, as `xray-assets.mjs` left them: centred on the origin. */
type Looks = { look: string; geometry: THREE.BufferGeometry }[];

/** With `reducedMotion` nothing turns or flows, and the parts show as soon as they come. */
export function createDrivetrain(reducedMotion: boolean): Drivetrain {
  const metal = (metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ metalness, roughness, transparent: true, opacity: 0 });
  /** The models' looks, and the site's own colour for each. */
  const mat: Record<string, THREE.MeshStandardMaterial> = {
    casting: metal(0.7, 0.42),
    steel: metal(1, 0.26),
    dark: metal(0.2, 0.6),
    accent: metal(0.6, 0.35),
  };
  const shell = shellMaterial();
  const line = new THREE.LineBasicMaterial({ transparent: true, opacity: 0 });
  const flowing = { color: { value: new THREE.Color() }, opacity: { value: 0 }, phase: { value: 0 } };
  const group = new THREE.Group();
  group.visible = false;
  const inLayer = (object: THREE.Object3D) => object.traverse((o) => o.layers.set(XRAY_LAYER));

  // The gearbox's casing: a bell at the front, where it meets the engine, narrowing to the back.
  const { from, to, radius, endRadius } = GEARBOX;
  const length = from[2] - to[2];
  const profile = [0, 0.08, 0.22, 0.4, 0.7, 0.96, 1].map((t) => {
    const bell = t < 0.22 ? 1 : t < 0.4 ? 1 - ((t - 0.22) / 0.18) * 0.32 : 0.68 - ((t - 0.4) / 0.6) * (0.68 - endRadius / radius);
    return new THREE.Vector2(radius * bell, -t * length);
  });
  profile.unshift(new THREE.Vector2(0.01, 0));
  profile.push(new THREE.Vector2(0.01, -length));
  const casing = new THREE.Mesh(new THREE.LatheGeometry(profile, 40).rotateX(Math.PI / 2), shell);
  // Turned to run back along -z from its front, as the gearbox does.
  casing.position.set(...from);
  casing.renderOrder = 3;
  group.add(casing);

  // The torque's flow, stretch by stretch, each carrying on from where the one it comes from ends.
  const ends = new Map<string, number>();
  const key = (p: readonly number[]) => p.map((v) => v.toFixed(2)).join(',');
  for (const flow of FLOWS) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < flow.path.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...flow.path[i - 1]!), new THREE.Vector3(...flow.path[i]!)));
    const span = path.getLength();
    const start = ends.get(key(flow.path[0]!)) ?? 0;
    ends.set(key(flow.path[flow.path.length - 1]!), start + span);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(8, Math.round(span * 2)), FLOW.radius(flow.share), 14), flowMaterial(flowing, start, span, flow.share));
    tube.renderOrder = 4;
    group.add(tube);
  }

  // A leader from each part to its name.
  const leaders = DRIVETRAIN.flatMap((part) => [new THREE.Vector3(...part.anchor), new THREE.Vector3(...part.labelAt)]);
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(leaders), line));
  inLayer(group);

  let opacity = 0;
  let arrived = 0;
  let requested = false;
  let models: Map<PartModel, Looks> | null = null;
  /** The shafts' spinning parts and their rates, for each turn of the crank. */
  const spinners: { part: THREE.Object3D; rate: number }[] = [];
  let spin = 0;

  const fade = (): void => {
    group.visible = opacity > 0.001;
    const solid = opacity * arrived;
    for (const material of Object.values(mat)) material.opacity = solid;
    line.opacity = opacity;
    shell.uniforms.opacity!.value = opacity;
    flowing.opacity.value = opacity;
  };

  /** A model's looks as meshes, in a group the caller places and sizes. */
  const meshes = (model: PartModel): THREE.Group => {
    const holder = new THREE.Group();
    for (const { look, geometry } of models!.get(model)!) holder.add(new THREE.Mesh(geometry, mat[look] ?? mat.casting));
    return holder;
  };

  const fit = (part: Fitted): THREE.Group => {
    const inner = meshes(part.model);
    inner.rotation.y = part.turn ?? 0;
    inner.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
    const place = new THREE.Group();
    place.add(inner);
    place.position.set(...part.centre);
    place.scale.setScalar(Math.min(part.size[0] / size.x, part.size[1] / size.y, part.size[2] / size.z));
    return place;
  };

  const shaft = (bar: Bar, rate: number): THREE.Group => {
    const inner = meshes('shaft');
    const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
    const a = new THREE.Vector3(...bar.from);
    const b = new THREE.Vector3(...bar.to);
    const place = new THREE.Group();
    place.position.copy(a).lerp(b, 0.5);
    place.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
    const spinner = new THREE.Group();
    spinner.scale.set((bar.radius * 2) / size.x, (bar.radius * 2) / size.y, a.distanceTo(b) / size.z);
    spinner.add(inner);
    place.add(spinner);
    spinners.push({ part: spinner, rate });
    return place;
  };

  const build = (scene: THREE.Object3D): void => {
    models = new Map();
    for (const model of ['engine', 'turbo', 'differential', 'shaft'] as const) {
      const node = scene.getObjectByName(model);
      if (!node) throw new Error(`The drivetrain's parts have no ${model}`);
      const looks: Looks = [];
      // Each look's corners in the model's own frame: the loader may keep them packed small, with a scale on their node.
      node.updateMatrixWorld(true);
      const into = node.matrixWorld.clone().invert();
      node.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const packed = part.geometry.getAttribute('position');
        const plain = new THREE.BufferGeometry().setIndex(part.geometry.getIndex());
        plain.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: packed.count * 3 }, (_, i) => packed.getComponent(Math.floor(i / 3), i % 3)), 3));
        const geometry = toCreasedNormals(plain.applyMatrix4(into.clone().multiply(part.matrixWorld)), CREASE);
        looks.push({ look: (part.material as THREE.Material).name, geometry });
      });
      models.set(model, looks);
    }
    const parts = new THREE.Group();
    parts.add(...[ENGINE, TURBO, FRONT_DIFF, CENTRE_DIFF, REAR_DIFF].map(fit));
    parts.add(shaft(PROP_SHAFT, DRIVE.propShaft), ...HALF_SHAFTS.map((bar) => shaft(bar, DRIVE.wheel)));
    inLayer(parts);
    group.add(parts);
    if (reducedMotion) arrived = 1;
    fade();
  };

  return {
    group,
    labelPoints: DRIVETRAIN.map((part) => new THREE.Vector3(...part.labelAt)),
    splitPoints: SPLIT_TAGS.map((tag) => new THREE.Vector3(...tag.at)),
    load() {
      if (requested) return;
      requested = true;
      new GLTFLoader()
        .setMeshoptDecoder(MeshoptDecoder)
        .loadAsync(URL)
        .then((gltf) => build(gltf.scene))
        .catch((err: unknown) => console.warn('The drivetrain could not be loaded:', err));
    },
    setOpacity(to) {
      if (to === opacity) return;
      opacity = to;
      fade();
    },
    step(dt, revs) {
      if (reducedMotion) return;
      flowing.phase.value += dt * (DRIVE.flowBase + DRIVE.flowPerRev * revs);
      spin += dt * revs * Math.PI * 2;
      for (const { part, rate } of spinners) part.rotation.z = spin * rate;
      if (models && arrived < 1) {
        arrived = Math.min(1, arrived + dt / ARRIVAL);
        fade();
      }
    },
    applyTheme(token) {
      const metalTone = token('--metal');
      mat.casting!.color = metalTone.clone().multiplyScalar(0.72);
      mat.steel!.color = metalTone.clone();
      mat.dark!.color = token('--tyre');
      mat.accent!.color = token('--gold');
      shell.uniforms.color!.value = token('--ink');
      line.color = token('--ink');
      flowing.color.value = token('--fire');
    },
  };
}

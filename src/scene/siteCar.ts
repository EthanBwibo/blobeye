import * as THREE from 'three';
import { createStageCar, loadCarModel, type CarModel, type StageCar } from '../game/carModel';

/**
 * The car on the sheets: the same model the stage drives (`src/game/carModel.ts`), lit by the studio, with an
 * X-ray of itself. Empty until the model arrives, then it fades in.
 */
export interface SiteCar {
  /** In the model's own units (100 long, ground at y = 0). The caller scales and places it. */
  group: THREE.Group;
  /** 'loading' until the model has come, then 'ready', or 'missing' if it could not be had. */
  readonly state: 'loading' | 'ready' | 'missing';
  /** 0 is the painted car; 1 is an X-ray of it, its surfaces gone and only their edges left, in ink. */
  setXray(amount: number): void;
  /** Fade the whole car: 1 is there, 0 is gone. */
  setOpacity(opacity: number): void;
  /** Turn the wheels as if the car had rolled forward this far, in its own units. */
  setRolled(distance: number): void;
  /** Move on its fade-in by `dt` seconds. */
  step(dt: number): void;
  applyTheme(token: (name: string) => THREE.Color): void;
}

/** How long the car takes to fade in once it has come, in seconds. */
const ARRIVAL = 0.8;
/**
 * How strongly each look shows in the X-ray, where not fully. The lamps' insides and the metal (the intercooler's
 * fins, the grille's mesh) are packed so tight that their edges pile up into a smudge.
 */
const XRAY_STRENGTH: Readonly<Record<string, number>> = { headlamp: 0, amber: 0, metal: 0.15 };

/**
 * The X-ray: each surface drawn faintly face on and strongly where it turns away from the eye, so the car reads
 * as its own outlines and edges, the inside ones too.
 */
function xrayMaterial(shared: { color: THREE.IUniform<THREE.Color>; opacity: THREE.IUniform<number> }, strength: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, strength: { value: strength } },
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
      uniform float strength;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
        gl_FragColor = vec4(color, strength * opacity * (0.03 + 0.6 * pow(edge, 4.0)));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** `model` is the model on its way: the one the game loads too, unless a test hands it one. */
export function createSiteCar(reducedMotion: boolean, model: Promise<CarModel | null> = loadCarModel()): SiteCar {
  const group = new THREE.Group();
  /** The X-ray's colour and how far it has come on, shared by its materials, one for each strength. */
  const xray = { color: { value: new THREE.Color() }, opacity: { value: 0 } };
  const xrays = new Map<number, THREE.ShaderMaterial>();
  const xrayOf = (strength: number): THREE.ShaderMaterial => {
    const known = xrays.get(strength) ?? xrayMaterial(xray, strength);
    xrays.set(strength, known);
    return known;
  };
  let state: SiteCar['state'] = 'loading';
  let car: StageCar | null = null;
  /** The car's own materials, with the opacity each has when the car is solid. */
  const looks: { material: THREE.Material; opacity: number; transparent: boolean }[] = [];
  const solids: THREE.Mesh[] = [];
  let ghosts: THREE.Mesh[] = [];
  let shade: THREE.ShaderMaterial | null = null;
  let theme: ((name: string) => THREE.Color) | null = null;
  let arrived = 0;
  let amount = 0;
  let shown = 1;
  let rolled = 0;

  const apply = (): void => {
    const there = shown * arrived;
    const solid = there * (1 - amount);
    for (const { material, opacity, transparent } of looks) {
      material.transparent = transparent || solid < 1;
      material.opacity = opacity * solid;
    }
    for (const mesh of solids) mesh.visible = solid > 0.002;
    for (const mesh of ghosts) mesh.visible = there * amount > 0.002;
    xray.opacity.value = there * amount;
    if (shade) shade.uniforms.opacity!.value = there * (1 - 0.6 * amount);
  };

  const wear = (model: CarModel): void => {
    car = createStageCar(model);
    if (theme) car.applyTheme(theme);
    car.setRolled(rolled);
    const seen = new Set<THREE.Material>();
    car.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const material = part.material as THREE.Material;
      if (material instanceof THREE.ShaderMaterial) {
        shade = material;
        return;
      }
      solids.push(part);
      if (!seen.has(material)) {
        seen.add(material);
        looks.push({ material, opacity: material.opacity, transparent: material.transparent });
      }
    });
    // Each part's X-ray beside it, on the same shape, so it turns with the wheels.
    ghosts = solids.filter((part) => XRAY_STRENGTH[part.name] !== 0).map((part) => {
      const ghost = new THREE.Mesh(part.geometry, xrayOf(XRAY_STRENGTH[part.name] ?? 1));
      ghost.renderOrder = 2;
      part.parent!.add(ghost);
      ghost.position.copy(part.position);
      ghost.rotation.copy(part.rotation);
      return ghost;
    });
    group.add(car.group);
    arrived = reducedMotion ? 1 : 0;
    state = 'ready';
    apply();
  };

  void model.then((loaded) => {
    if (loaded) wear(loaded);
    else state = 'missing';
  });

  return {
    group,
    get state() {
      return state;
    },
    setXray(to) {
      if (to === amount) return;
      amount = to;
      apply();
    },
    setOpacity(to) {
      if (to === shown) return;
      shown = to;
      apply();
    },
    setRolled(distance) {
      rolled = distance;
      car?.setRolled(distance);
    },
    step(dt) {
      if (state !== 'ready' || arrived >= 1) return;
      arrived = Math.min(1, arrived + dt / ARRIVAL);
      apply();
    },
    applyTheme(token) {
      theme = token;
      car?.applyTheme(token);
      xray.color.value = token('--ink');
    },
  };
}

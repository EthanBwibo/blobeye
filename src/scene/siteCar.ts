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
  /** The reflections the car's own materials show, in place of the scene's. */
  setEnvironment(map: THREE.Texture): void;
  applyTheme(token: (name: string) => THREE.Color): void;
}

/** How long the car takes to fade in once it has come, in seconds. */
const ARRIVAL = 0.8;
/**
 * The car's looks as the sheets show them, under the studio rather than the stage's sky. The glass is a dark tint
 * that reflects; the amber, which the model has only inside its headlamps, where it reads as orange
 * blotches, is a chrome reflector instead, and the lamps' own bowls are bright chrome rather than grey.
 */
const SHEET_LOOKS = {
  paint: { envMapIntensity: 0.55 },
  glass: { color: 0x243446, roughness: 0.03, metalness: 0.4, opacity: 0.7, envMapIntensity: 1.7 },
  amber: { color: 0xe8ecf0, roughness: 0.12, metalness: 1, envMapIntensity: 1.2 },
  headlamp: { color: 0xc9d0d8, roughness: 0.12, metalness: 0.9, envMapIntensity: 1.2 },
} as const;
/** The key light over the car's front quarter and the rim light behind it, for a studio product look. */
const KEY = { at: [60, 90, 70], intensity: 0.9 } as const;
const RIM = { at: [-70, 50, -80], intensity: 1.4 } as const;

/**
 * How strongly each look shows in the X-ray, where not fully. The body's shell is the outline; the wheels and the
 * glasshouse are fainter. Left out: the lamps' insides and the metal (the intercooler's fins, the grille's mesh, the
 * exhaust), packed so tight that their edges pile up into a smudge, and the rough plastic underneath, which only
 * crosses the drivetrain.
 */
const XRAY_STRENGTH: Readonly<Record<string, number>> = { headlamp: 0, amber: 0, metal: 0, matte: 0, glass: 0.25, black: 0.4, tail: 0.4, tyre: 0.55, gold: 0.5 };

/**
 * The X-ray: each surface drawn only where it turns away from the eye, with no fill face on, so the car reads as
 * its own outlines and edges and what is inside it stays clear. The far side's edges are fainter than the near side's.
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
        float near = gl_FrontFacing ? 1.0 : 0.3;
        gl_FragColor = vec4(color, strength * opacity * near * 0.7 * pow(edge, 3.5));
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
  let environment: THREE.Texture | null = null;
  // The studio's lights, parts of the car: they dim as it fades or turns to its X-ray, so the engine is lit as before.
  const lights = [KEY, RIM].map(({ at, intensity }) => {
    const light = new THREE.DirectionalLight(0xffffff, 0);
    light.position.set(at[0], at[1], at[2]);
    light.userData.intensity = intensity;
    group.add(light, light.target);
    return light;
  });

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
    for (const light of lights) light.intensity = (light.userData.intensity as number) * solid;
    if (shade) shade.uniforms.opacity!.value = there * (1 - 0.85 * amount);
  };

  const wear = (model: CarModel): void => {
    car = createStageCar(model);
    if (theme) car.applyTheme(theme);
    car.setRolled(rolled);
    const seen = new Set<THREE.Material>();
    for (const name of ['paint', 'glass', 'amber', 'headlamp'] as const) {
      const material = (car.group.getObjectByName(name) as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
      if (!material) continue;
      const { color, ...rest } = SHEET_LOOKS[name] as { color?: number } & THREE.MeshStandardMaterialParameters;
      material.setValues(rest);
      if (color !== undefined) material.color.set(color);
    }
    car.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const material = part.material as THREE.Material;
      if (environment && material instanceof THREE.MeshStandardMaterial) material.envMap = environment;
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
    setEnvironment(map) {
      environment = map;
      car?.group.traverse((part) => {
        if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial) {
          part.material.envMap = map;
          part.material.needsUpdate = true;
        }
      });
    },
    applyTheme(token) {
      theme = token;
      car?.applyTheme(token);
      xray.color.value = token('--ink');
    },
  };
}

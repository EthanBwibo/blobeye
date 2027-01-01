/**
 * The car, on the sheets and on the stage: "Subaru Impreza WRX STi 2004 Custom" by Mac CGI (CC BY 4.0, `public/car/LICENSE.txt`),
 * a tuned Hawkeye, kept as its author built it. `scripts/car-model.mjs` turns the download into
 * `public/car/sti.glb`: in the drawn car's frame and units (100 long, +z to the front, ground at y = 0), with
 * its axles where `WHEELS` puts them, its body joined into one shape for each look, and one wheel.
 *
 * Loaded once a visit, as the page opens: the sheets draw it (`src/scene/siteCar.ts`) and the stage drives it. If
 * it cannot be loaded, the stage drives a plain stand-in (`standInCar`), so a failed load never stops the game.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WHEELS } from '../car/model';

const URL = `${import.meta.env.BASE_URL}car/sti.glb`;

/** One shape for each look, as the model names them: the paint, the black trim and glass, the chrome, the lamps. */
type Looks = Map<string, THREE.Mesh>;

/** The model as loaded, shared by every stage built from it. */
export interface CarModel {
  /** The body, in the car's own units and frame. */
  body: Looks;
  /** One wheel, centred on its axle, which runs along x; its face looks out to +x, the car's left. */
  wheel: Looks;
  /** Where the middle of each wheel goes. */
  wheels: readonly { at: THREE.Vector3; front: boolean; left: boolean }[];
  /** The tyre's radius, in the car's units. */
  radius: number;
}

/** The car as the stage drives it, in its own units: the world scales and places `group`. */
export interface StageCar {
  group: THREE.Group;
  /** Turn the wheels as if the car had rolled forward this far, in its own units. */
  setRolled(distance: number): void;
  /** Turn the front wheels by this angle in radians. Positive steers to the car's right. */
  setSteer(angle: number): void;
  /** How far the ground is below the wheels, in car units: 0 on the ground. The shadow under it stays down there. */
  setAir(below: number): void;
  /** Light the lamps: the headlamps from 0 (off) to 1 (full beam at night), the brake lamps from 0 to 1. */
  setLamps(head: number, brake: number): void;
  /** Re-read the colours. `token` turns a CSS custom property name into a colour. */
  applyTheme(token: (name: string) => THREE.Color): void;
}

/** Each part's corners as plain numbers in the car's frame, its node's place and size worked in. The loader keeps them packed small. */
function unpacked(mesh: THREE.Mesh): THREE.BufferGeometry {
  mesh.updateWorldMatrix(true, false);
  const shape = mesh.geometry.clone();
  const point = new THREE.Vector3();
  const plain = (name: string, place: (v: THREE.Vector3) => void): void => {
    const packed = shape.getAttribute(name);
    const out = new Float32Array(packed.count * 3);
    for (let i = 0; i < packed.count; i++) {
      place(point.fromBufferAttribute(packed, i));
      point.toArray(out, i * 3);
    }
    shape.setAttribute(name, new THREE.BufferAttribute(out, 3));
  };
  const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  plain('position', (v) => v.applyMatrix4(mesh.matrixWorld));
  plain('normal', (v) => v.applyMatrix3(turn).normalize());
  // The bounds came with the packed corners: measured again, or the part is culled where it is not.
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  return shape;
}

/** The model from what the loader made of `sti.glb`. Throws if it is not the shape `car-model.mjs` writes. */
export function carModelFrom(scene: THREE.Object3D): CarModel {
  scene.updateMatrixWorld(true);
  const looks = (name: string): Looks => {
    const node = scene.getObjectByName(name);
    if (!node) throw new Error(`The car model has no ${name}`);
    const found: Looks = new Map();
    node.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const material = part.material as THREE.MeshStandardMaterial;
      found.set(material.name, new THREE.Mesh(unpacked(part), material));
    });
    return found;
  };
  const body = looks('body');
  const wheel = looks('wheel');
  const wheels = ['front-left', 'front-right', 'rear-left', 'rear-right'].map((name) => {
    const node = scene.getObjectByName(`wheel-${name}`);
    if (!node) throw new Error(`The car model has no wheel-${name}`);
    return { at: node.getWorldPosition(new THREE.Vector3()), front: name.startsWith('front'), left: name.endsWith('left') };
  });
  const tyre = wheel.get('tyre');
  if (!tyre || !body.get('paint')) throw new Error('The car model has no tyre or paint');
  tyre.geometry.computeBoundingBox();
  return { body, wheel, wheels, radius: tyre.geometry.boundingBox!.max.y };
}

let loading: Promise<CarModel | null> | null = null;
let loaded: CarModel | null | undefined;

/** Fetch the model, once a visit. Null if it could not be had. */
export function loadCarModel(): Promise<CarModel | null> {
  loading ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(URL)
    .then((gltf) => carModelFrom(gltf.scene))
    .catch((err: unknown) => {
      console.warn('The car model could not be loaded:', err);
      return null;
    })
    .then((model) => (loaded = model));
  return loading;
}

/** The model if it has come, null if it could not be had, undefined while it is on its way. */
export const carModel = (): CarModel | null | undefined => loaded;

/**
 * The shadow under the car: a wide soft edge, deeper under the middle of the body, and darkest where each
 * tyre touches. `spread` is 0 with the car on the ground; as it leaves the ground the shadow widens and thins.
 * Its tyres are where the model's are, on `WHEELS`.
 */
export function shadowMaterial(): THREE.ShaderMaterial {
  const tyres = [WHEELS.frontZ, WHEELS.rearZ].flatMap((z) => [1, -1].map((s) => `vec2(${(s * WHEELS.track).toFixed(2)}, ${z.toFixed(2)})`));
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, opacity: { value: 1 }, spread: { value: 0 } },
    vertexShader: `
      varying vec2 vPlace;
      void main() {
        vPlace = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float opacity;
      uniform float spread;
      varying vec2 vPlace;
      float roundBox(vec2 p, vec2 size, float r) {
        vec2 d = abs(p) - size + r;
        return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
      }
      float tyre(vec2 at) {
        vec2 d = (vPlace - at) / vec2(3.6, 7.0);
        return exp(-dot(d, d));
      }
      void main() {
        float edge = roundBox(vPlace, vec2(18.5, 48.5), 9.0);
        // A long soft edge, eased so it has no line where it ends, and a deeper core under the floor of the car
        float soft = 1.0 - smoothstep(-10.0 - 6.0 * spread, 15.0 + 14.0 * spread, edge);
        float core = 1.0 - smoothstep(-16.0, -2.0, edge);
        float body = (0.3 * soft * soft + 0.12 * core) / (1.0 + 1.2 * spread);
        float tyres = (${tyres.map((t) => `tyre(${t})`).join(' + ')}) * max(0.0, 1.0 - 3.0 * spread);
        gl_FragColor = vec4(color, opacity * min(0.8, body + 0.5 * tyres));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/** How brightly each lamp shines when it is on, as many times as white: above 1 it glows. */
const GLOW = { head: 4, running: 0.6, brake: 3.4 } as const;

/**
 * The car for one stage. Its looks are the model's own, as its author made them (black trim and glass, chrome,
 * the amber and clear lenses, the tyres), but the paint, the wheels and the tail lamps take the site's colours,
 * and the paint is a clearcoat over metallic blue. They reflect the stage's sky (`scene.environment`).
 */
/**
 * The looks that cast the car's shadow from the sun, where the stage draws one: its outline from the sun, the
 * body, windows, bumpers, sills and tyres, in about half the car's triangles. The chrome, the lamps and the rims
 * are inside that outline, or too small to show in it.
 */
const CASTS = new Set(['paint', 'black', 'matte', 'tyre']);

export function createStageCar(model: CarModel): StageCar {
  const group = new THREE.Group();
  const own = new Map<string, THREE.MeshStandardMaterial>();
  const look = (name: string): THREE.MeshStandardMaterial => {
    const known = own.get(name);
    if (known) return known;
    const from = (model.body.get(name) ?? model.wheel.get(name))!.material as THREE.MeshStandardMaterial;
    const made =
      name === 'paint'
        ? new THREE.MeshPhysicalMaterial({ metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide })
        : from.clone();
    made.name = name;
    own.set(name, made);
    return made;
  };
  for (const [name, part] of model.body) {
    const mesh = new THREE.Mesh(part.geometry, look(name));
    mesh.name = name;
    mesh.castShadow = CASTS.has(name);
    mesh.receiveShadow = !mesh.material.transparent;
    group.add(mesh);
  }

  // The four wheels: the one wheel four times, turned half round on the right to face out, each look of it a
  // draw. Not an InstancedMesh: on ANGLE (Direct3D 11) writing its matrices every frame, as the wheels turn,
  // held each frame up until the graphics card was done with the last, about 7 ms a frame on the bench.
  const wheels = model.wheels.map(({ front, left }) => {
    const wheel = new THREE.Group();
    wheel.name = `wheel ${front ? 'front' : 'rear'}-${left ? 'left' : 'right'}`;
    // Turned about the upright (the steering), then about the axle (the rolling).
    wheel.rotation.order = 'YXZ';
    for (const [name, part] of model.wheel) {
      const mesh = new THREE.Mesh(part.geometry, look(name));
      mesh.name = name;
      mesh.castShadow = CASTS.has(name);
      mesh.receiveShadow = true;
      wheel.add(mesh);
    }
    group.add(wheel);
    return wheel;
  });
  let steer = 0;
  let spin = 0;
  const placeWheels = (): void => {
    model.wheels.forEach(({ at, front, left }, i) => {
      // Rolling forward turns the top of a wheel to the front: about +x on the left, and so the other way
      // round on the right, whose wheel is the left one turned half round.
      const wheel = wheels[i]!;
      wheel.position.copy(at);
      wheel.rotation.set(left ? spin : -spin, (left ? 0 : Math.PI) - (front ? steer : 0), 0);
    });
  };
  placeWheels();

  // Its own shadow under it, on the ground: the drawing's, which has its tyres where these are.
  const shade = shadowMaterial();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(120, 180).rotateX(-Math.PI / 2).translate(0, 0.04, 0), shade);
  group.add(shadow);

  const paint = look('paint');
  const tail = look('tail');
  const headlamp = look('headlamp');
  return {
    group,
    setRolled(distance) {
      spin = distance / model.radius;
      placeWheels();
    },
    setSteer(angle) {
      steer = angle;
      placeWheels();
    },
    setAir(below) {
      const air = Math.max(0, below);
      shadow.position.y = -air;
      shade.uniforms.spread!.value = Math.min(1, air / 45);
    },
    setLamps(head, brake) {
      headlamp.emissiveIntensity = GLOW.head * head;
      tail.emissiveIntensity = GLOW.running * Math.min(1, head * 4) + GLOW.brake * brake;
    },
    applyTheme(token) {
      paint.color = token('--body-blue');
      look('gold').color = token('--wheel-gold');
      tail.color = token('--tail-red');
      tail.emissive = token('--tail-glow');
      headlamp.emissive = token('--sun').lerp(new THREE.Color(1, 1, 1), 0.6);
      shade.uniforms.color!.value = token('--ground-shade');
    },
  };
}

/** How the ghost is drawn: a see-through car of one colour, showing only its nearest surface. */
export interface Ghost {
  group: THREE.Group;
  applyTheme(token: (name: string) => THREE.Color): void;
}

/**
 * The best run's car: the model joined into one shape, drawn twice, first only into the depth so that the
 * second, see-through, shows only the surface nearest the camera and none of the car's insides.
 */
export function createGhost(model: CarModel, opacity: number): Ghost {
  const shapes = [...model.body]
    .filter(([, part]) => !(part.material as THREE.Material).transparent)
    .map(([, part]) => part.geometry);
  const spot = new THREE.Matrix4();
  for (const { at, left } of model.wheels) {
    spot.makeTranslation(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeRotationY(left ? 0 : Math.PI));
    for (const part of model.wheel.values()) shapes.push(part.geometry.clone().applyMatrix4(spot));
  }
  const bare = shapes.map((shape) => {
    const plain = new THREE.BufferGeometry();
    plain.setAttribute('position', shape.getAttribute('position'));
    plain.setAttribute('normal', shape.getAttribute('normal'));
    plain.setIndex(shape.getIndex());
    return plain;
  });
  const joined = mergeGeometries(bare);
  if (!joined) throw new Error('The ghost could not be joined');
  const group = new THREE.Group();
  const depth = new THREE.Mesh(joined, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide }));
  const seen = new THREE.MeshStandardMaterial({ transparent: true, opacity, depthWrite: false, depthFunc: THREE.LessEqualDepth, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
  const shown = new THREE.Mesh(joined, seen);
  // Drawn after the car and the dust, so they show through it; the depth first, then the colour over it.
  depth.renderOrder = 8;
  shown.renderOrder = 9;
  group.add(depth, shown);
  return {
    group,
    applyTheme(token) {
      seen.color = token('--body-blue');
    },
  };
}

/**
 * The car when the model could not be had: a painted box on four wheels, in the model's frame and units, so the
 * stage can still be driven. Nobody should see it unless the network has let them down.
 */
export function standInCar(): StageCar {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ metalness: 0.4, roughness: 0.4 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
  group.add(new THREE.Mesh(new THREE.BoxGeometry(34, 13, 96).translate(0, 11.5, 0), paint));
  group.add(new THREE.Mesh(new THREE.BoxGeometry(26, 11, 42).translate(0, 23, -6), paint));
  const wheels = [WHEELS.frontZ, WHEELS.rearZ].flatMap((z) =>
    [1, -1].map((side) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(WHEELS.radius, WHEELS.radius, WHEELS.width, 16).rotateZ(Math.PI / 2), rubber);
      wheel.position.set(side * WHEELS.track, WHEELS.radius, z);
      wheel.rotation.order = 'YXZ';
      group.add(wheel);
      return { wheel, front: z > 0 };
    }),
  );
  const shade = shadowMaterial();
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(120, 180).rotateX(-Math.PI / 2).translate(0, 0.04, 0), shade));
  return {
    group,
    setRolled: (distance) => wheels.forEach(({ wheel }) => (wheel.rotation.x = distance / WHEELS.radius)),
    setSteer: (angle) => wheels.forEach(({ wheel, front }) => (wheel.rotation.y = front ? -angle : 0)),
    setAir: (below) => void (shade.uniforms.spread!.value = Math.min(1, Math.max(0, below) / 45)),
    setLamps: () => undefined,
    applyTheme(token) {
      paint.color = token('--body-blue');
      shade.uniforms.color!.value = token('--ground-shade');
    },
  };
}

/** The stand-in again, see-through, for the ghost. */
export function standInGhost(opacity: number): Ghost {
  const car = standInCar();
  car.group.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const material = part.material as THREE.Material;
    material.transparent = true;
    material.opacity = opacity;
    material.depthWrite = false;
    // Drawn after the car, so the car shows through it and not the other way round.
    part.renderOrder = 8;
  });
  return { group: car.group, applyTheme: car.applyTheme };
}

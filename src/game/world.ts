/**
 * The Safari stage in 3D: the road across the savannah, the bush, the hills, the sky, the car and its dust,
 * what lies on the road (rocks, a ford, a bridge, crests and a herd of zebra), and the ghost of the best run.
 * This file only draws. Where things are comes from `stage.ts` and `scenery.ts`, how the car moves from
 * `handling.ts`, and where the camera sits from `chase.ts`.
 *
 * The game's ground is x and y seen from above. Here that is x and z, with y up, so a heading of 0 still
 * points along +x and turning right still looks like turning right.
 *
 * Part of the game's chunk: nothing here may be imported by the main page.
 */
import * as THREE from 'three';
import { createGhost, createStageCar, standInCar, standInGhost, type CarModel } from './carModel';
import { onBoard, type CameraMode, type Place } from './chase';
import type { CarState } from './handling';
import { VERGE, branchParts, groundAt, roomAt, type Species } from './hazards';
import { SKIES, type Light } from './light';
import { NAIVASHA_BUSH, RUN_OUT, growGrass, growScenery, roadFrame, scatter, type BushMix } from './scenery';
import type { GhostPose } from './ghost';
import { KERB_WIDTH, placeAt, type Stage } from './stage';
import { QUALITY, drawnRatio, type QualityLevel } from './quality';
import { createPost } from './post';
import { photoSky, skyFor, type EnvAssets, type SurfaceMaps, type SurfaceName } from './envAssets';
import { createBush3D, type Bush3D } from './bush3d';
import { Looks, createPlains, placeAnimal, type Placed, type Plains3D } from './fauna3d';
import { plainsOf, type HerdSpec } from './herds';
import { START_GANTRY, createFurniture, type Furniture } from './furniture';

/** The car is drawn this long, in metres. */
export const CAR_LENGTH = 4.6;
/** Metres per unit of the car model, which is 100 long. */
export const UNIT = CAR_LENGTH / 100;
/** The opacity of the ghost car. */
const GHOST_OPACITY = 0.32;
/** The front wheels turn this far at full lock, in radians. */
const FULL_LOCK = 0.42;
/** How close the camera may see: far enough for the chase camera, close enough for the bonnet camera. */
const NEAR = { outside: 0.5, onBoard: 0.1 } as const;

/** One puff of dust, or of spray from the ford. */
export interface Puff {
  x: number;
  y: number;
  height: number;
  /** How wide it is, in metres. */
  width: number;
  /** 0 is invisible, 1 is solid. */
  fade: number;
  /** 0 is dust, 1 is water. */
  wet: number;
}

export interface View {
  car: CarState;
  /** -1 is full left, 1 is full right. */
  steer: number;
  /** How far the wheels have rolled, in metres. */
  rolled: number;
  /** The body leaning into its springs, in radians: positive `dive` is nose down, positive `lean` is left side up. */
  dive: number;
  lean: number;
  /** How high the car is above the flat ground: on the crest, and in the air past it. */
  lift: number;
  /** How far the wheels are off the road, in metres: 0 except in a jump. The shadow stays on the road. */
  air: number;
  /**
   * Where each animal is on the ground, and the way it is facing. One knocked aside by the car may be turned
   * over by `roll` (radians about its length: π/2 lies on its side) and off the ground by `lift` metres.
   */
  animals: readonly { kind: 'zebra' | Species; x: number; y: number; heading: number; roll?: number; lift?: number }[];
  /** How strongly the headlights light the way: 0 is off, 1 is full beam at night. */
  lamps: number;
  /** How hard the brake is pressed, from 0 to 1: the brake lamps light with it. */
  braking: number;
  eye: Place;
  target: Place;
  /** The lens, in degrees. */
  fov: number;
  dust: readonly Puff[];
  /** Where the best run's car is, or null for no ghost. */
  ghost: GhostPose | null;
  /** Which camera. The close chase if left out. */
  camera?: CameraMode;
  /** How far the picture is shifted off centre, as shares of the screen's width and height: the drawing's framing, on the way in. */
  shift?: readonly [number, number];
}

export interface WorldOptions {
  /** The bush beside this stage's road. */
  bush?: BushMix;
  /** How finely it is drawn (see `QUALITY`). Standard if left out. */
  quality?: QualityLevel;
  /** The car's model (`loadCarModel`). Without it the stage draws the drawing's car. */
  car?: CarModel | null;
  /** The scenery from real assets (`loadEnvAssets`). Without it the stage draws its own simple bush and ground. */
  env?: EnvAssets | null;
  /** The herds on this stage's plains (`PLAINS`), drawn where their models have come. */
  plains?: readonly HerdSpec[];
}

export interface World {
  canvas: HTMLCanvasElement;
  resize(width: number, height: number): void;
  /** Re-read the colours, as they stand for `scope`: the game's screen carries the time of day's own. */
  applyTheme(scope?: Element): void;
  /** Move the sun and the haze to a time of day. The colours follow with `applyTheme`. */
  setLight(light: Light): void;
  draw(view: View): void;
  /**
   * On the way in from the drawing sheet: show the stage only out to `reach` metres from `at`, its edge drawn
   * in ink and dissolving into the sheet, which shows through everything else; and the sky and far hills
   * only `far` of the way in (0 to 1). Infinity for the whole stage.
   */
  setReveal(reach: number, at?: { x: number; y: number }, far?: number): void;
  /** The most puffs of dust this world will draw. */
  mostDust: number;
  /** Draw at this share of the level's full size, from 1 down: the automatic resolution (`stepScaling` in `quality.ts`). */
  setScale(scale: number): void;
  /** What the last frame cost. Read it after `draw`: the counts start again with each frame. */
  stats(): WorldStats;
  /** For finding out what the draw calls are: the last view drawn again, its draws counted by what was drawn. Development only. */
  census(): CensusRow[];
  /** Let go of the graphics memory. The world cannot be drawn again. */
  dispose(): void;
}

export interface WorldStats {
  /** Draw calls and triangles in the last frame. */
  calls: number;
  triangles: number;
  /** The picture's size in pixels, as drawn: the screen's size times the pixel ratio. */
  width: number;
  height: number;
  /** The level it is drawn at, and the share of that level's full size. */
  quality: QualityLevel;
  scale: number;
}

/** A kind of thing drawn: whose it is, its material and its kind of object. */
export interface CensusRow {
  what: string;
  /** Draw calls it took, and triangles. */
  calls: number;
  triangles: number;
  /** How many objects of this kind are shown, in view or not: more than were drawn means some were culled. */
  shown: number;
}

/**
 * The headlights: where they are, which way they point, and how strongly they shine. One set of uniforms,
 * shared by every material they fall on, so moving the car moves the beams everywhere at once.
 */
const lamp = {
  lampOn: { value: 0 },
  lampAt: { value: new THREE.Vector3() },
  lampAhead: { value: new THREE.Vector2(1, 0) },
};

/**
 * Two beams from the nose, spreading as they go and fading out by about 95 metres, with a pool of light
 * round the front of the car. They light what stands in them up to about head height: the road, the
 * bush, the animals and the markers. Returns how much brighter a place is: 0 is untouched.
 */
const LAMP_GLSL = `
  varying vec3 vLampWorld;
  uniform float lampOn;
  uniform vec3 lampAt;
  uniform vec2 lampAhead;
  float lampGlow() {
    if (lampOn <= 0.0) return 0.0;
    vec2 d = vLampWorld.xz - lampAt.xz;
    float ahead = dot(d, lampAhead);
    float side = dot(d, vec2(-lampAhead.y, lampAhead.x));
    float tall = 1.0 - smoothstep(2.5, 6.0, vLampWorld.y - lampAt.y);
    float pool = (1.0 - smoothstep(1.5, 6.0, length(d))) * step(-1.5, ahead) * 0.55;
    if (ahead < 0.3) return lampOn * pool * tall;
    float beam = 0.0;
    for (int i = 0; i < 2; i++) {
      float off = i == 0 ? -0.75 : 0.75;
      float s = (side - off * (1.0 + ahead * 0.015)) / (ahead * 0.3 + 0.7);
      beam = max(beam, exp(-s * s * 2.4));
    }
    float reach = (1.0 - smoothstep(25.0, 95.0, ahead)) * smoothstep(0.3, 5.0, ahead);
    return lampOn * max(pool, beam * reach) * tall;
  }
`;

/**
 * The way in from the drawing sheet: the stage only shows out to `revealR` metres from `revealAt`, with a
 * ragged edge in ink, and past it the sheet shows through. Far past every stage, it is all there.
 * `farShow` does the same for the sky and the far hills, in a dither of small blocks.
 */
const reveal = {
  revealR: { value: 1e6 },
  revealAt: { value: new THREE.Vector2() },
  revealInk: { value: new THREE.Color() },
  farShow: { value: 1 },
};
const REVEAL_GLSL = `
  uniform float revealR;
  uniform vec2 revealAt;
  uniform vec3 revealInk;
  float revealNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  vec3 revealed(vec3 colour) {
    if (revealR > 1.0e5) return colour;
    float edge = length(vLampWorld.xz - revealAt) - revealR + (revealNoise(vLampWorld.xz * 0.22) - 0.5) * (5.0 + revealR * 0.18);
    if (edge > 0.0) discard;
    // Ink only along the edge, as if the sheet were burning back from the stage.
    return mix(colour, revealInk, smoothstep(-1.4, 0.0, edge));
  }
`;
const DITHER_GLSL = `
  uniform float farShow;
  bool hiddenFar() {
    if (farShow >= 1.0) return false;
    vec2 cell = floor(gl_FragCoord.xy / 4.0);
    return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) > farShow;
  }
`;

/** Have a far-off material come in through the sheet, by `farShow`, on the way in. */
function dithered<M extends THREE.Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, reveal);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DITHER_GLSL}`)
      .replace('#include <opaque_fragment>', 'if (hiddenFar()) discard;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'far-dither';
  return material;
}

/**
 * What the ground is like close up, worked out in the shader from where each point is, with no picture: a
 * fine grain and a coarser roll, which tip the surface (its bumps catch the light), mottle its colour and
 * vary its shine. `fine` and `coarse` are how many bumps a metre, `bump` how far they tip it, `grain` how
 * much the colour varies, `shine` how much smoother the smoothest places are than the material's roughness.
 * Close up only: farther than about 70 m it is flat, so it does not shimmer.
 */
interface Surface {
  fine: number;
  coarse: number;
  bump: number;
  grain: number;
  shine: number;
  roughness: number;
}
const SURFACES = {
  gravel: { fine: 6.5, coarse: 0.8, bump: 0.2, grain: 0.2, shine: 0.1, roughness: 0.93 },
  grass: { fine: 2.6, coarse: 0.3, bump: 0.3, grain: 0.28, shine: 0.05, roughness: 1 },
  sand: { fine: 2.2, coarse: 0.45, bump: 0.15, grain: 0.12, shine: 0.05, roughness: 0.96 },
  mud: { fine: 1.4, coarse: 0.35, bump: 0.2, grain: 0.2, shine: 0.6, roughness: 0.5 },
  water: { fine: 0.9, coarse: 0.22, bump: 0.12, grain: 0.04, shine: 0.5, roughness: 0.12 },
  wood: { fine: 0.6, coarse: 3.5, bump: 0.15, grain: 0.18, shine: 0.1, roughness: 0.85 },
  paint: { fine: 4, coarse: 0.8, bump: 0.15, grain: 0.08, shine: 0.1, roughness: 0.8 },
} satisfies Record<string, Surface>;

const SURFACE_GLSL = (s: Surface) => `
  // The fine grain fades out where a pixel covers more than about a third of a bump, so it never shimmers.
  float surfaceFine;
  float surfaceHeight(vec2 p) {
    return revealNoise(p * ${s.fine.toFixed(3)}) * 0.55 * surfaceFine + revealNoise(p * ${s.coarse.toFixed(3)} + 17.0) * 0.45;
  }
  float surfaceNear() {
    return 1.0 - smoothstep(18.0, 70.0, distance(vLampWorld, cameraPosition));
  }
`;
const SURFACE_COLOUR = (s: Surface) => `
  #include <color_fragment>
  surfaceFine = 1.0 - smoothstep(0.15, 0.45, length(fwidth(vLampWorld.xz)) * ${s.fine.toFixed(3)});
  float surfaceAt = surfaceHeight(vLampWorld.xz);
  diffuseColor.rgb *= 1.0 + (surfaceAt - 0.5) * ${(s.grain * 2).toFixed(3)} * (0.4 + 0.6 * surfaceNear());
`;
const SURFACE_ROUGHNESS = (s: Surface) => `
  #include <roughnessmap_fragment>
  roughnessFactor *= 1.0 - ${s.shine.toFixed(3)} * smoothstep(0.35, 0.75, surfaceAt);
`;
const SURFACE_NORMAL = (s: Surface) => `
  #include <normal_fragment_maps>
  {
    float near = surfaceNear();
    if (near > 0.0) {
      float e = ${(0.25 / s.fine).toFixed(4)};
      vec2 slope = vec2(surfaceHeight(vLampWorld.xz + vec2(e, 0.0)) - surfaceAt, surfaceHeight(vLampWorld.xz + vec2(0.0, e)) - surfaceAt) / e;
      vec3 tip = (viewMatrix * vec4(-slope.x, 0.0, -slope.y, 0.0)).xyz;
      normal = normalize(normal + tip * ${(s.bump / s.fine).toFixed(4)} * near);
    }
  }
`;

/**
 * How bright the markers' reflectors flash back in the headlights, as a multiple: far brighter at night, so
 * they glow, than in a day's faint wash.
 */
const reflectorGain = { value: 9 };

/**
 * The water's reflection: what stands over it, drawn from under the water's surface (`reflect` in
 * `createWorld`), and how to find a place's own point in that picture. Shown only near the water.
 */
const mirror = {
  mirrorMap: { value: null as THREE.Texture | null },
  mirrorMatrix: { value: new THREE.Matrix4() },
  mirrorOn: { value: 0 },
};
/** Over the water's own colour, more of the reflection the flatter it is seen, rippled by its surface. */
const MIRROR_GLSL = `
  if (mirrorOn > 0.0) {
    vec4 inMirror = mirrorMatrix * vec4(vLampWorld, 1.0);
    vec2 ripple = (vec2(surfaceHeight(vLampWorld.xz * 1.7), surfaceHeight(vLampWorld.zx * 1.3 + 5.0)) - 0.5) * 0.03;
    vec3 seen = texture2D(mirrorMap, inMirror.xy / inMirror.w + ripple).rgb;
    float grazing = 1.0 - max(normalize(cameraPosition - vLampWorld).y, 0.0);
    outgoingLight = mix(outgoingLight, seen, mirrorOn * (0.3 + 0.55 * grazing * grazing * grazing));
  }
`;

/**
 * A ground drawn from real maps (`envAssets.ts`), tiled by where each point is, `tile` metres a repeat: each
 * sampled twice, at two sizes and turned, blended by a slow noise, so the repeat never shows. A `patch` of a
 * second ground shows through in places, a noise's worth. With `normals`, the maps' bumps catch the light near
 * the camera. `ragged` is the half width of a strip whose edges fray into what is beside it, over its last metre.
 */
interface GroundLook {
  main: SurfaceMaps;
  tile: number;
  patch?: { maps: SurfaceMaps; tile: number; share: number };
  normals: boolean;
  ragged?: number;
  /** How much stronger than the photograph's its light and shade are drawn (1 as it is), and how much its colour wanders over tens of metres. */
  contrast: number;
  vary: number;
  /** How much of its colour is kept (1 all of it): the murram toned down from the photograph's orange toward brown. */
  saturation?: number;
}

const GROUND_GLSL = (look: GroundLook) => `
  uniform sampler2D groundDiff;
  uniform sampler2D groundNr;
  uniform vec3 groundMean;
  ${look.patch ? 'uniform sampler2D patchDiff;\nuniform sampler2D patchNr;\nuniform vec3 patchMean;' : ''}
  varying float vAcross;
  float groundBlend;
  float groundPatch;
  float groundNear;
  // Both samples only where the two sizes meet: most of the ground is wholly one or the other.
  vec4 groundTwo(sampler2D map, vec2 p, float tile) {
    vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
    vec4 seen;
    if (groundBlend <= 0.0) seen = texture2D(map, vec2(p.x, -p.y) / tile);
    else if (groundBlend >= 1.0) seen = texture2D(map, vec2(q.x, -q.y) / (tile * 1.93) + 0.37);
    else seen = mix(texture2D(map, vec2(p.x, -p.y) / tile), texture2D(map, vec2(q.x, -q.y) / (tile * 1.93) + 0.37), groundBlend);
    return seen;
  }
`;
const GROUND_COLOUR = (look: GroundLook) => `
  #include <color_fragment>
  {
    vec2 p = vLampWorld.xz;
    ${
      look.ragged
        ? `float fray = (abs(vAcross) - ${(look.ragged - 1).toFixed(2)}) + (revealNoise(p * 3.3) * 0.55 + revealNoise(p * 0.9 + 4.0) * 0.45 - 0.5) * 1.4;
    if (fray > 0.55) discard;`
        : ''
    }
    groundBlend = smoothstep(0.3, 0.7, revealNoise(p * 0.043));
    groundNear = 1.0 - smoothstep(18.0, 60.0, distance(vLampWorld, cameraPosition));
    vec3 albedo = groundTwo(groundDiff, p, ${look.tile.toFixed(2)}).rgb / groundMean;
    ${
      look.patch
        ? `groundPatch = smoothstep(${(1 - look.patch.share).toFixed(2)} - 0.12, ${(1 - look.patch.share).toFixed(2)} + 0.12, revealNoise(p * 0.028 + 9.0) * 0.75 + revealNoise(p * 0.19) * 0.25);
    if (groundPatch > 0.0) albedo = mix(albedo, groundTwo(patchDiff, p, ${look.patch.tile.toFixed(2)}).rgb / patchMean, groundPatch);`
        : ''
    }
    // The maps' light and shade a little stronger than the photograph's, and a slow change of colour over tens
    // of metres, as the ground is never one colour.
    albedo = max(mix(vec3(1.0), albedo, ${look.contrast.toFixed(2)}), 0.0);
    diffuseColor.rgb *= albedo * (${(1 - look.vary).toFixed(2)} + ${(2 * look.vary).toFixed(2)} * revealNoise(mat2(0.6, 0.8, -0.8, 0.6) * p * 0.012 + 3.0));
    ${look.saturation !== undefined ? `diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, ${look.saturation.toFixed(2)});` : ''}
  }
`;
/** Near the camera only: farther off the bumps and the shine are too small to see, and cost as much. */
const GROUND_ROUGHNESS = (look: GroundLook) => `
  #include <roughnessmap_fragment>
  vec3 groundNrAt = vec3(0.5, 0.5, 1.0);
  if (groundNear > 0.0) {
    groundNrAt = groundTwo(groundNr, vLampWorld.xz, ${look.tile.toFixed(2)}).rgb;
    ${look.patch ? `if (groundPatch > 0.0) groundNrAt = mix(groundNrAt, groundTwo(patchNr, vLampWorld.xz, ${look.patch.tile.toFixed(2)}).rgb, groundPatch);` : ''}
    roughnessFactor = mix(roughnessFactor, clamp(groundNrAt.b * 1.1, 0.78, 1.0), 0.85 * groundNear);
  }
`;
/** The map's normal is x along the map, y up it: the map's up runs to -z on the ground, as its v does. */
const GROUND_NORMAL = `
  #include <normal_fragment_maps>
  if (groundNear > 0.0) {
    vec2 tipXY = groundNrAt.xy * 2.0 - 1.0;
    vec3 tip = vec3(tipXY.x, 0.0, -tipXY.y) * 0.8;
    normal = normalize(normal + (viewMatrix * vec4(tip, 0.0)).xyz * groundNear);
  }
`;

interface LampOptions {
  /** How many times brighter it is drawn where the headlights fall, at most; or a reflector's gain. */
  gain?: number | 'reflector';
  /** The grain of the ground, worked out in the shader (`SURFACES`). */
  surface?: Surface;
  /** The ground from real maps instead. */
  maps?: GroundLook;
  /** The water's reflection. */
  mirrored?: boolean;
  /** An edit of the material's own, after these, and its key. */
  extra?: { key: string; edit: (shader: THREE.WebGLProgramParametersWithUniforms) => void };
}

/**
 * Have the headlights light a material: it is drawn `gain` times brighter where they fall, at most. With a
 * `surface`, it also has the grain of the ground (`SURFACES`), or with `maps` the real ground; `mirrored`, the
 * water's reflection.
 */
function litByLamps<M extends THREE.Material>(material: M, { gain = 3.2, surface, maps, mirrored = false, extra }: LampOptions = {}): M {
  const gainGlsl = gain === 'reflector' ? 'lampGain' : gain.toFixed(2);
  const groundUniforms = maps
    ? {
        groundDiff: { value: maps.main.diff },
        groundNr: { value: maps.main.nr },
        groundMean: { value: maps.main.mean },
        ...(maps.patch ? { patchDiff: { value: maps.patch.maps.diff }, patchNr: { value: maps.patch.maps.nr }, patchMean: { value: maps.patch.maps.mean } } : {}),
      }
    : {};
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lamp, reveal, groundUniforms, gain === 'reflector' ? { lampGain: reflectorGain } : {}, mirrored ? mirror : {});
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vLampWorld;${maps ? '\nattribute float across;\nvarying float vAcross;' : ''}`).replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 lampWorld = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lampWorld = instanceMatrix * lampWorld;
      #endif
      vLampWorld = (modelMatrix * lampWorld).xyz;${maps ? '\nvAcross = across;' : ''}`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${LAMP_GLSL}\n${REVEAL_GLSL}${gain === 'reflector' ? '\nuniform float lampGain;' : ''}${surface ? SURFACE_GLSL(surface) : ''}${maps ? GROUND_GLSL(maps) : ''}${mirrored ? '\nuniform sampler2D mirrorMap;\nuniform mat4 mirrorMatrix;\nuniform float mirrorOn;' : ''}`,
      )
      .replace('#include <opaque_fragment>', `outgoingLight *= 1.0 + lampGlow() * ${gainGlsl};\n${mirrored ? MIRROR_GLSL : ''}outgoingLight = revealed(outgoingLight);\n#include <opaque_fragment>`);
    if (surface) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <color_fragment>', SURFACE_COLOUR(surface))
        .replace('#include <roughnessmap_fragment>', SURFACE_ROUGHNESS(surface))
        .replace('#include <normal_fragment_maps>', SURFACE_NORMAL(surface));
    } else if (maps) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <color_fragment>', GROUND_COLOUR(maps))
        .replace('#include <roughnessmap_fragment>', GROUND_ROUGHNESS(maps))
        .replace('#include <normal_fragment_maps>', maps.normals ? GROUND_NORMAL : '#include <normal_fragment_maps>');
    }
    extra?.edit(shader);
  };
  const mapsKey = maps ? `-maps-${maps.tile}-${maps.normals}-${maps.ragged ?? 0}-${maps.contrast}-${maps.vary}-${maps.saturation ?? 1}-${maps.patch ? `${maps.patch.tile}-${maps.patch.share}` : ''}` : '';
  const key = `lamps-${gain}${surface ? `-${Object.values(surface).join('-')}` : ''}${mapsKey}${mirrored ? '-mirror' : ''}${extra ? `-${extra.key}` : ''}`;
  material.customProgramCacheKey = () => key;
  return material;
}

/** How bright a colour looks, in linear light. */
const brightness = (colour: THREE.Color): number => colour.r * 0.2126 + colour.g * 0.7152 + colour.b * 0.0722;
/** How much of the sky's colour is taken out of the light it throws on the stage (see `relight`). */
const SKY_GREY = 0.8;
/** How much of the photographed sky shows over the drawn one, above the horizon's band. */
const PHOTO_SHARE = 0.85;
/** How dark the shadows under the trees are at each time of day. */
const TREE_SHADE: Record<Light, number> = { dawn: 0.4, midday: 0.55, dusk: 0.45, night: 0.18 };

/** Which way the sun is, as it hangs in the sky and as it lights the stage. */
const SUN = new THREE.Vector3(...SKIES.dusk.sun).normalize();

/** Give a shape flat facets, so the sun lights each face of it on its own. */
function shaded(geometry: THREE.BufferGeometry, faceted = true): THREE.BufferGeometry {
  const shape = faceted && geometry.index ? geometry.toNonIndexed() : geometry;
  shape.computeVertexNormals();
  return shape;
}

/**
 * A strip laid along the road from one distance to another. `profile` is its cross-section, as
 * [metres right of the middle, height] from left to right.
 */
function strip(
  stage: Stage,
  from: number,
  to: number,
  profile: readonly (readonly [number, number])[],
  step = 4,
  lift: (distance: number, across: number) => number = () => 0,
): THREE.BufferGeometry {
  const rows = Math.max(1, Math.ceil((to - from) / step));
  const cols = profile.length;
  const points = new Float32Array((rows + 1) * cols * 3);
  /** How far right of the middle each corner is, for a strip whose edges fray (`GroundLook.ragged`). */
  const out = new Float32Array((rows + 1) * cols);
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const distance = from + ((to - from) * i) / rows;
    const { x, y, right } = roadFrame(stage, distance);
    profile.forEach(([across, height], j) => {
      points.set([x + right[0] * across, height + lift(distance, across), y + right[1] * across], (i * cols + j) * 3);
      out[i * cols + j] = across;
    });
    if (i === rows) break;
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      index.push(a, a + 1, a + cols, a + cols, a + 1, a + cols + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  geometry.setAttribute('across', new THREE.BufferAttribute(out, 1));
  geometry.setIndex(index);
  return geometry;
}

/** Several shapes as one, so they are drawn together. All must be indexed and carry only positions. */
function joined(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const points: number[] = [];
  const index: number[] = [];
  for (const part of parts) {
    const start = points.length / 3;
    points.push(...(part.getAttribute('position').array as Float32Array));
    for (const i of part.getIndex()!.array) index.push(start + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  return geometry;
}

/** A box `long` along x, `tall` and `wide`, tipped by `tilt` about z and moved to x, y, z. The animals are made of these. */
const box = (long: number, tall: number, wide: number, x: number, y: number, z = 0, tilt = 0): THREE.BufferGeometry => {
  const shape = new THREE.BoxGeometry(long, tall, wide);
  if (tilt) shape.rotateZ(tilt);
  return shape.translate(x, y, z);
};

/** Each animal as two parts, each in one colour: its body (`pale`) and its markings (`dark`). All face along +x and stand on the ground. */
type AnimalShape = { pale: THREE.BufferGeometry; dark: THREE.BufferGeometry };

/** A giraffe: tall on long legs, its neck reaching up and forward, with brown patches and a dark mane. */
function giraffeShapes(): AnimalShape {
  const pale = [box(1.7, 0.8, 0.62, 0, 2.15, 0, 0.12), box(0.34, 1.9, 0.3, 0.95, 3.25, 0, -0.42), box(0.62, 0.3, 0.3, 1.45, 4.15, 0, -0.25)];
  const dark = [box(0.06, 1.7, 0.08, 0.82, 3.3, 0, -0.42), box(0.06, 0.25, 0.06, 1.3, 4.42, 0.08), box(0.06, 0.25, 0.06, 1.3, 4.42, -0.08), box(0.05, 0.9, 0.05, -0.88, 1.85, 0, 0.3)];
  for (const x of [-0.62, 0.62]) {
    for (const z of [-0.2, 0.2]) {
      pale.push(box(0.14, 1.85, 0.14, x, 0.92, z));
      dark.push(box(0.16, 0.12, 0.16, x, 0.06, z));
    }
  }
  // The patches: squares a little proud of the body and the neck.
  for (const [x, y] of [[-0.5, 2.3], [0, 2.4], [0.45, 2.25], [-0.25, 2.0], [0.25, 1.95]] as const) dark.push(box(0.36, 0.3, 0.66, x, y));
  for (const [x, y] of [[0.78, 2.75], [0.98, 3.25], [1.15, 3.7]] as const) dark.push(box(0.2, 0.26, 0.34, x, y, 0, -0.42));
  return { pale: shaded(joined(pale)), dark: shaded(joined(dark)) };
}

/** A warthog: low and barrel-bodied, a long head with pale tusks, a bristly mane and its tail held straight up. */
function warthogShapes(): AnimalShape {
  const pale = [box(1.0, 0.5, 0.48, 0, 0.55, 0), box(0.46, 0.34, 0.36, 0.66, 0.5, 0, -0.25)];
  const dark = [box(0.7, 0.1, 0.12, -0.05, 0.84), box(0.04, 0.4, 0.04, -0.52, 0.95, 0, -0.15), box(0.16, 0.18, 0.2, 0.92, 0.38, 0, -0.25)];
  for (const z of [-0.14, 0.14]) pale.push(box(0.16, 0.05, 0.05, 0.96, 0.5, z, 0.6));
  for (const x of [-0.34, 0.34]) for (const z of [-0.15, 0.15]) dark.push(box(0.1, 0.32, 0.1, x, 0.16, z));
  return { pale: shaded(joined(pale)), dark: shaded(joined(dark)) };
}

/** An ostrich: a black body of feathers with a white tail, on long bare legs, with a long bare neck. */
function ostrichShapes(): AnimalShape {
  const dark = [box(0.95, 0.62, 0.62, 0, 1.3, 0, 0.1), box(0.5, 0.42, 0.66, -0.15, 1.12, 0)];
  const pale = [box(0.12, 1.15, 0.12, 0.42, 2.05, 0, -0.18), box(0.26, 0.16, 0.16, 0.56, 2.66), box(0.3, 0.3, 0.5, -0.56, 1.42, 0, 0.5)];
  for (const z of [-0.14, 0.14]) pale.push(box(0.1, 1.1, 0.1, 0.05, 0.55, z), box(0.26, 0.06, 0.12, 0.12, 0.03, z));
  return { pale: shaded(joined(pale)), dark: shaded(joined(dark)) };
}

/** A flamingo: pink, on one thin leg, with its neck in an S and a dark tip to its beak. */
function flamingoShapes(): AnimalShape {
  const pale = [
    box(0.56, 0.3, 0.28, 0, 1.02, 0, 0.15),
    box(0.08, 0.42, 0.08, 0.26, 1.32, 0, -0.5),
    box(0.08, 0.34, 0.08, 0.3, 1.66, 0, 0.45),
    box(0.16, 0.1, 0.1, 0.3, 1.86),
    box(0.06, 0.9, 0.06, 0, 0.45),
    // The other leg, tucked up
    box(0.05, 0.3, 0.05, 0.05, 0.72, 0.06, 1.2),
  ];
  const dark = [box(0.14, 0.06, 0.06, 0.44, 1.81, 0, 0.6), box(0.2, 0.12, 0.3, -0.24, 1.08, 0, 0.2)];
  return { pale: shaded(joined(pale)), dark: shaded(joined(dark)) };
}

/** A zebra from a few boxes, facing along +x and standing on the ground: its pale parts, and its dark ones. */
function zebraShapes(): AnimalShape {
  // Body, neck and head
  const pale = [box(1.5, 0.6, 0.48, 0, 1.08), box(0.3, 0.7, 0.26, 0.78, 1.5, 0, -0.5), box(0.46, 0.24, 0.24, 1.08, 1.8, 0, -0.35)];
  // Muzzle, mane and tail
  const dark = [box(0.16, 0.2, 0.2, 1.3, 1.72, 0, -0.35), box(0.07, 0.6, 0.07, 0.62, 1.62, 0, -0.5), box(0.06, 0.5, 0.06, -0.78, 1.0, 0, 0.25)];
  for (const x of [-0.56, 0.56]) {
    for (const z of [-0.15, 0.15]) {
      pale.push(box(0.12, 0.7, 0.12, x, 0.45, z));
      dark.push(box(0.14, 0.12, 0.14, x, 0.06, z));
    }
  }
  // Stripes: bands a little proud of the body and the neck
  for (let i = 0; i < 5; i++) dark.push(box(0.1, 0.62, 0.5, -0.56 + i * 0.28, 1.08));
  for (let i = 0; i < 2; i++) dark.push(box(0.09, 0.3, 0.28, 0.7 + i * 0.1, 1.4 + i * 0.2, 0, -0.5));
  return { pale: shaded(joined(pale)), dark: shaded(joined(dark)) };
}

/** A line of hills all the way round, as a wall whose top edge rises and falls. */
function hillRing(radius: number, height: number, seed: number): THREE.BufferGeometry {
  const random = scatter(seed);
  const waves = [2, 3, 5, 8, 13].map((count, i) => ({ count, phase: random() * Math.PI * 2, size: [0.3, 0.26, 0.2, 0.14, 0.1][i]! }));
  const steps = 240;
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const rise = waves.reduce((sum, w) => sum + w.size * Math.sin(angle * w.count + w.phase), 0.45);
    const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    points.push(x, -20, z, x, height * Math.max(0.06, rise), z);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  return geometry;
}

/**
 * The sky: pale at the horizon, deeper overhead, with a low sun and its glow. Where the time of day's photographed
 * sky has come (`skyFor`), it shows over the drawn one above the horizon band: turned so its sun stands where the
 * stage's does, and stretched up or down so its sun is as high (`photoSun`: the photograph's sun's height and the
 * stage's, in radians). `photoGrey` takes its colour out, for the light it throws on the stage.
 */
function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color() },
      haze: { value: new THREE.Color() },
      sun: { value: new THREE.Color() },
      sunAt: { value: SUN },
      sunGlow: { value: 1 },
      farShow: reveal.farShow,
      photo: { value: null as THREE.Texture | null },
      photoOn: { value: 0 },
      photoExposure: { value: 1 },
      photoGrey: { value: 0 },
      photoTurn: { value: 0 },
      photoSun: { value: new THREE.Vector2(0.1, 0.1) },
    },
    vertexShader: `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 haze;
      uniform vec3 sun;
      uniform vec3 sunAt;
      uniform float sunGlow;
      uniform sampler2D photo;
      uniform float photoOn;
      uniform float photoExposure;
      uniform float photoGrey;
      uniform float photoTurn;
      uniform vec2 photoSun;
      varying vec3 vWay;
      ${DITHER_GLSL}
      vec3 photoAt(vec3 way) {
        float up = asin(clamp(way.y, -1.0, 1.0));
        float round = atan(way.z, way.x) + photoTurn;
        float from = up < photoSun.y
          ? up * photoSun.x / max(photoSun.y, 0.001)
          : photoSun.x + (up - photoSun.y) * (1.5708 - photoSun.x) / max(1.5708 - photoSun.y, 0.001);
        vec3 seen = texture2D(photo, vec2(round * 0.15915494 + 0.5, max(from, 0.004) * 0.31830989 + 0.5)).rgb;
        return mix(seen, vec3(dot(seen, vec3(0.2126, 0.7152, 0.0722))), photoGrey) * photoExposure;
      }
      void main() {
        if (hiddenFar()) discard;
        vec3 way = normalize(vWay);
        vec3 tone = mix(haze, top, smoothstep(0.02, 0.55, way.y));
        if (photoOn > 0.0) tone = mix(tone, photoAt(way), photoOn * smoothstep(0.0, 0.2, way.y));
        float near = max(0.0, dot(way, sunAt));
        tone = mix(tone, sun, 0.5 * pow(near, 28.0) + smoothstep(0.9988, 0.9993, near));
        // The disc itself brighter than white, so it glows.
        tone += sun * (sunGlow - 1.0) * smoothstep(0.9986, 0.9993, near);
        gl_FragColor = vec4(tone, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
}

/** Dust and spray: soft round puffs that always face the camera, and thin out right in front of it. */
function dustMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, spray: { value: new THREE.Color() }, pixels: { value: 600 } },
    vertexShader: `
      attribute float width;
      attribute float fade;
      attribute float wet;
      uniform float pixels;
      varying float vFade;
      varying float vWet;
      void main() {
        vWet = wet;
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        float away = max(0.1, -seen.z);
        vFade = fade * smoothstep(1.5, 6.0, away);
        gl_PointSize = min(width * pixels / away, pixels * 0.55);
        gl_Position = projectionMatrix * seen;
        // Tested as if at its nearest, half its width nearer: a puff is drawn all at one depth, and the ground,
        // which writes its depth, would cut off its lower half in a straight line.
        vec4 nearest = projectionMatrix * vec4(seen.xy, min(seen.z + width * 0.5, -0.6), 1.0);
        gl_Position.z = nearest.z / nearest.w * gl_Position.w;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform vec3 spray;
      varying float vFade;
      varying float vWet;
      void main() {
        float rim = length(gl_PointCoord - 0.5) * 2.0;
        float alpha = vFade * (1.0 - smoothstep(0.3, 1.0, rim));
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(mix(color, spray, vWet), alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * The car's shadow from the sun, drawn from the sun's side into a map that follows the car: the map's size in
 * pixels, how far round the car it reaches and how far off the sun is drawn from, in metres, how soft its edge
 * is, and how far it is pushed off the surfaces it falls from, so they do not shadow themselves.
 */
const SHADOW = { size: 1024, reach: 3.2, away: 30, soft: 2.5, bias: -0.0004, normalBias: 0.03 } as const;

/** The car's lamps as points of light brighter than white, so they glow: seen only from the way each faces. */
function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { pixels: { value: 600 }, brightness: { value: 0 } },
    vertexShader: `
      attribute vec3 tint;
      attribute vec3 facing;
      uniform float pixels;
      uniform float brightness;
      varying vec3 vTint;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        float toward = dot(normalize(cameraPosition - world.xyz), facing);
        vTint = tint * brightness * smoothstep(-0.1, 0.6, toward);
        vec4 seen = viewMatrix * world;
        gl_PointSize = 0.7 * pixels / max(0.5, -seen.z);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      varying vec3 vTint;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float glow = exp(-r * r * 5.0);
        if (glow < 0.01) discard;
        gl_FragColor = vec4(vTint * glow, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** The headlights' beams in the air: how far they reach, how wide they are there, and how far they dip, in metres and radians. */
const CONE = { length: 26, radius: 3.4, dip: 0.035 } as const;

/** The beams: faint, brightest by the lamps and towards their middles, fading out before the cone ends and where it meets the ground. */
function coneMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(1, 0.93, 0.8).multiplyScalar(0.07) } },
    vertexShader: `
      varying float vAlong;
      varying vec3 vWorld;
      varying vec3 vNormal;
      void main() {
        vAlong = position.x / ${CONE.length.toFixed(1)};
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float vAlong;
      varying vec3 vWorld;
      varying vec3 vNormal;
      void main() {
        float fall = pow(1.0 - clamp(vAlong, 0.0, 1.0), 2.2) * smoothstep(0.0, 0.06, vAlong);
        float middle = pow(abs(dot(normalize(vNormal), normalize(cameraPosition - vWorld))), 1.6);
        float above = smoothstep(0.0, 0.5, vWorld.y);
        gl_FragColor = vec4(tint * fall * middle * above, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Where the lamps' faces are on the car, in metres from its middle: ahead, to the right, up, and which way each
 * shines (1 forward, -1 back). As `scripts/car-model.mjs` measures them on the model.
 */
const LAMPS = [
  [2.18, 0.62, 0.68, 1],
  [2.18, -0.62, 0.68, 1],
  [-2.15, 0.62, 0.83, -1],
  [-2.15, -0.62, 0.83, -1],
] as const;

export function createWorld(stage: Stage, options: WorldOptions = {}): World {
  const quality = options.quality ?? 'standard';
  const { mostDust, antialias, bloom, shadow: casts, shafts, reflection } = QUALITY[quality];
  // See-through, so the drawing sheet can show through the stage on the way in. The edges are smoothed in
  // the picture the stage is drawn into (`post.ts`), not on the screen.
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
  // Counted over the whole frame, the glow and the grade included, not only its last draw.
  renderer.info.autoReset = false;
  let scale = 1;
  renderer.setPixelRatio(drawnRatio(quality, window.devicePixelRatio));
  const picture = createPost(renderer, { bloom, shafts, samples: antialias ? 4 : 0 });
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const fog = new THREE.Fog(0, SKIES.dusk.fog.near, SKIES.dusk.fog.far);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(58, 1, NEAR.outside, 2600);

  /**
   * A thing's own colour, lit by the sun and the sky (`SKIES`) and by the headlights where they fall. Matt
   * unless it says otherwise. The sky and the hills are too far away for any of it.
   */
  const flat = (options: THREE.MeshStandardMaterialParameters = {}) => litByLamps(new THREE.MeshStandardMaterial({ roughness: 0.9, ...options }));
  const far = (options: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial(options);
  /**
   * Painted on the ground, with the grain of what it is (`SURFACES`): drawn first, in order, and never in the
   * way of anything standing on it. In one pass: three draws a see-through, two-sided material twice, its far
   * side and then its near one, and the far side of the ground is never in view. Not in the water's
   * reflection, which shows only what stands over it.
   */
  const onGround = new Set<THREE.Material>();
  const env = options.env ?? null;
  /** The real ground for a surface, where the scenery has come (`envAssets.ts`); else its grain, worked out in the shader. */
  const realGround = (main: SurfaceName, tile: number, extra: Partial<GroundLook> = {}): GroundLook | undefined =>
    env ? { main: env.surfaces[main], tile, normals: quality !== 'lite', contrast: 1.2, vary: 0.14, ...extra } : undefined;
  const patchOf = (name: SurfaceName, tile: number, share: number): GroundLook['patch'] => (env && quality !== 'lite' ? { maps: env.surfaces[name], tile, share } : undefined);
  const ground = (surface: Surface, options: THREE.MeshStandardMaterialParameters = {}, mirrored = false, maps?: GroundLook) => {
    const material = litByLamps(
      new THREE.MeshStandardMaterial({ roughness: surface.roughness, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...options }),
      maps ? { maps } : { surface, mirrored },
    );
    onGround.add(material);
    return material;
  };
  const mat = {
    sky: skyMaterial(),
    farHills: dithered(far({ fog: false, depthWrite: false, side: THREE.DoubleSide })),
    nearHills: dithered(far({ fog: false, depthWrite: false, side: THREE.DoubleSide })),
    savannah: ground(SURFACES.grass, {}, false, realGround('grass', 3.2, { patch: patchOf('dirt', 3.4, 0.32), contrast: 1.7, vary: 0.24 })),
    verge: ground(SURFACES.gravel, {}, false, realGround('laterite', 2.6, { ragged: stage.halfWidth + 0.9, saturation: 0.85 })),
    road: ground(SURFACES.gravel, {}, false, realGround('road', 3.4, { ragged: stage.halfWidth, saturation: 0.72 })),
    washout: ground(SURFACES.gravel, {}, false, realGround('laterite', 2.6)),
    ruts: ground(SURFACES.gravel, { transparent: true, opacity: env ? 0.32 : 0.2 }, false, realGround('laterite', 2.2, { saturation: 0.72 })),
    paperLine: ground(SURFACES.paint),
    inkLine: ground(SURFACES.paint),
    berm: env ? litByLamps(new THREE.MeshStandardMaterial({ roughness: 1 }), { maps: realGround('laterite', 2.2, { normals: false, saturation: 0.85 }) }) : flat(),
    trunk: flat(),
    canopy: flat(),
    rock: flat({ roughness: 0.8 }),
    tuft: flat({ roughness: 1 }),
    ink: flat({ roughness: 0.6 }),
    paper: flat({ roughness: 0.6 }),
    gold: flat({ roughness: 0.45, metalness: 0.3 }),
    water: ground(SURFACES.water, {}, reflection),
    gully: ground(SURFACES.mud),
    plank: ground(SURFACES.wood),
    post: flat({ roughness: 0.7 }),
    rail: flat({ side: THREE.DoubleSide, roughness: 0.7 }),
    zebra: flat(),
    stripe: flat(),
    giraffe: flat(),
    giraffePatch: flat(),
    warthog: flat(),
    warthogDark: flat(),
    ostrich: flat(),
    ostrichPale: flat(),
    flamingo: flat(),
    flamingoDark: flat(),
    grass: ground(SURFACES.grass, {}, false, realGround('grass', 2.6, { patch: patchOf('dirt', 3.0, 0.42), contrast: 2.3, vary: 0.26 })),
    sand: ground(SURFACES.sand),
    sandRipple: ground(SURFACES.sand, { transparent: true, opacity: 0.35 }),
    mud: ground(SURFACES.mud),
    puddle: ground(SURFACES.water, { transparent: true, opacity: 0.55 }),
    steel: flat({ side: THREE.DoubleSide, roughness: 0.45, metalness: 0.6 }),
    kerbRed: ground(SURFACES.paint),
    kerbWhite: ground(SURFACES.paint),
    marker: flat({ roughness: 0.6 }),
    // The reflectors on the markers: they flash back at the headlights, and glow with it at night.
    reflector: litByLamps(new THREE.MeshStandardMaterial({ roughness: 0.4 }), { gain: 'reflector' }),
    wire: new THREE.LineBasicMaterial(),
    dust: dustMaterial(),
  };
  /** Everything the sun and the sky light (and the bush from real models, once it is grown below). */
  const litMaterials = Object.values(mat).filter((m): m is THREE.MeshStandardMaterial => m instanceof THREE.MeshStandardMaterial);
  let layer = -30;
  let roadLaid = false;
  /** Add something that is behind or under everything else. Each is drawn over the one before. */
  const backdrop = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = scene): THREE.Mesh => {
    if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = layer++;
    mesh.frustumCulled = false;
    // Laid on the ground after the road: each a step nearer than what was laid before it, so the depth written
    // under it does not hide it, and, where it is solid, writing its own, so the plain is not drawn over it.
    if (parent !== surround && roadLaid && !onTop.has(material)) {
      onTop.add(material);
      material.polygonOffset = true;
      material.polygonOffsetFactor = -1;
      material.polygonOffsetUnits = -2 * onTop.size;
      material.depthWrite = !material.transparent;
    }
    parent.add(mesh);
    return mesh;
  };

  // --- Sky, hills and the plain. These go wherever the camera goes, so they are always far away.
  const surround = new THREE.Group();
  scene.add(surround);
  backdrop(new THREE.SphereGeometry(1500, 32, 16), mat.sky, surround);
  backdrop(hillRing(1300, 130, 11), mat.farHills, surround);
  const hills = backdrop(hillRing(1000, 62, 29), mat.nearHills, surround);
  const plain = backdrop(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), mat.savannah, surround);

  // --- The road: red murram with a darker verge, and broken ruts so its speed shows
  const half = stage.halfWidth;
  const hazards = stage.hazards;
  const { crests, water, bridge } = hazards;
  const [from, to] = [-RUN_OUT, stage.length + RUN_OUT];
  const across = (left: number, right: number): [number, number][] => [[left, 0], [right, 0]];
  /** A crest lifts the road, and falls away to nothing in the grass beside it. */
  const rise = (distance: number, out: number): number => groundAt(hazards, distance) * Math.min(1, Math.max(0, (half + 10 - Math.abs(out)) / 8.8));
  /** A strip along the road that rides over the crests with it. */
  const lay = (begin: number, end: number, profile: readonly (readonly [number, number])[], step = 4) => strip(stage, begin, end, profile, step, rise);
  // Each crest's own earth, so the raised road does not hang in the air
  for (const crest of crests) {
    if (crest.height > 0) backdrop(lay(crest.at - crest.reach, crest.at + crest.reach, [[-half - 10, 0], [-half - 0.9, 0], [half + 0.9, 0], [half + 10, 0]], 2).translate(0, -0.04, 0), mat.savannah);
  }
  // The grass verge: where the grip starts to go (see `VERGE` in hazards.ts).
  const grassBand = backdrop(joined([lay(from, to, across(-half - VERGE.grass - 1, -half - 0.6)), lay(from, to, across(half + 0.6, half + VERGE.grass + 1))]), mat.grass);
  // Only under the road's frayed edges, not all the way under it, where it would be drawn for nothing.
  const vergeBand = backdrop(joined([lay(from, to, across(-half - 0.9, -half + 1.3)), lay(from, to, across(half - 1.3, half + 0.9))]), mat.verge);
  const roadBand = backdrop(lay(from, to, across(-half, half)), mat.road);
  // The ground is drawn top first, so what is under the road is not drawn at all: the road, then the grass and
  // the verge beside it, each a step farther back, then the plain behind them all, last of the opaque things.
  // What lies on the road (lines, ruts, patches) is drawn after it, a step nearer, and writes no depth.
  // Just after the sky and the hills, which write no depth.
  roadBand.renderOrder = hills.renderOrder + 0.1;
  grassBand.renderOrder = hills.renderOrder + 0.2;
  vergeBand.renderOrder = hills.renderOrder + 0.3;
  plain.renderOrder = 50;
  // And a little below the strips, as the step back alone does not keep it under them on every GPU.
  plain.position.y = -0.08;
  const onTop = new Set<THREE.Material>();
  const stepBack = (material: THREE.Material, steps: number, writes: boolean) => {
    material.polygonOffset = steps !== 0;
    material.polygonOffsetFactor = Math.sign(steps);
    material.polygonOffsetUnits = steps * 2;
    material.depthWrite = writes;
  };
  stepBack(mat.road, 0, true);
  stepBack(mat.grass, 2, true);
  stepBack(mat.verge, 1, true);
  stepBack(mat.savannah, 4, true);
  for (const m of [mat.road, mat.grass, mat.verge, mat.savannah]) onTop.add(m);
  roadLaid = true;
  // Start line, and a chequered finish
  const square = half / 4;
  backdrop(
    joined([lay(stage.startAt + START_GANTRY - 0.4, stage.startAt + START_GANTRY + 0.4, across(-half, half)), lay(stage.finishAt, stage.finishAt + square * 2, across(-half, half))]),
    mat.paperLine,
  );
  const chequers: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 2; row++) {
    for (let i = row; i < 8; i += 2) {
      chequers.push(lay(stage.finishAt + row * square, stage.finishAt + (row + 1) * square, across(-half + i * square, -half + (i + 1) * square)));
    }
  }
  backdrop(joined(chequers), mat.inkLine);
  const ruts: THREE.BufferGeometry[] = [];
  for (let d = from; d < to; d += 16) ruts.push(lay(d, d + 5, across(-half * 0.45, half * 0.45), 2.5));
  for (const side of [-1, 1]) ruts.push(lay(from, to, across(side * 1.9 - 0.35, side * 1.9 + 0.35)));
  backdrop(joined(ruts), mat.ruts);

  // --- Stretches of the road that are not plain murram
  const patches = hazards.patches ?? [];
  const random = scatter(stage.points.length * 7 + 3);
  for (const patch of patches) {
    const { kind, from: a, to: b } = patch;
    if (kind === 'sand') {
      // Drifted over the road, its edges ragged, with ripples the wind left.
      backdrop(lay(a - 3, b + 3, across(-half - 0.6, half + 0.6), 1.5), mat.sand);
      const ripples: THREE.BufferGeometry[] = [];
      for (let d = a; d < b; d += 2.2) ripples.push(lay(d, d + 0.5, across(-half * (0.4 + random() * 0.6), half * (0.4 + random() * 0.6)), 0.5));
      backdrop(joined(ripples), mat.sandRipple);
    } else if (kind === 'mud') {
      backdrop(lay(a - 2, b + 2, across(-half - 0.4, half + 0.4), 1.5), mat.mud);
      const puddles: THREE.BufferGeometry[] = [];
      for (let d = a + 1; d < b - 2; d += 3 + random() * 3) {
        const middle = (random() - 0.5) * half * 1.2;
        puddles.push(lay(d, d + 1.5 + random() * 2, across(middle - 1 - random() * 1.5, middle + 1 + random() * 1.5), 0.5));
      }
      backdrop(joined(puddles), mat.puddle);
    } else if (kind === 'washout') {
      // Gullies cut across the road by water, none quite all the way.
      backdrop(lay(a, b, across(-half, half), 1), mat.washout);
      const cuts: THREE.BufferGeometry[] = [];
      for (let d = a + 0.5; d < b - 0.5; d += 1.8 + random()) cuts.push(lay(d, d + 0.6 + random() * 0.5, across(-half * (0.7 + random() * 0.3), half * (0.6 + random() * 0.4)), 0.3));
      backdrop(joined(cuts), mat.gully);
    } else if (kind === 'grid') {
      // A pit with steel bars across it, and a fence either side that the grid is a gap in.
      backdrop(lay(a, b, across(-half - 0.5, half + 0.5), 0.5), mat.gully);
      const bars: THREE.BufferGeometry[] = [];
      for (let d = a + 0.1; d < b; d += 0.32) bars.push(lay(d, d + 0.12, across(-half - 0.5, half + 0.5), 0.12));
      scene.add(new THREE.Mesh(shaded(joined(bars).translate(0, 0.02, 0), false), mat.steel));
    } else if (kind === 'splash') {
      backdrop(lay(a, b, across(-30, 30)), mat.water);
    }
  }

  // --- Rumble strips on the outside of the tight corners: red and white blocks inside the edge
  const kerbs: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
  for (const kerb of stage.kerbs) {
    const [inner, outer] = kerb.side > 0 ? [half - KERB_WIDTH, half] : [-half, -half + KERB_WIDTH];
    let n = 0;
    for (let d = kerb.from; d < kerb.to; d += 1.6) kerbs[n++ % 2]!.push(lay(d, Math.min(kerb.to, d + 1.6), across(inner, outer), 1.6));
  }
  if (kerbs[0].length) backdrop(joined(kerbs[0]), mat.kerbRed);
  if (kerbs[1].length) backdrop(joined(kerbs[1]), mat.kerbWhite);

  // --- The ford: a stream lying over the road
  const hasWater = water.to > water.from && water.from >= 0;
  if (hasWater) backdrop(lay(water.from, water.to, across(-60, 60)), mat.water);

  // --- The bridge: a gully across the road, and a deck of planks over it
  const hasBridge = bridge.half < half && bridge.to > bridge.from && bridge.from >= 0;
  const deck = bridge.half + 1.3;
  if (hasBridge) {
    backdrop(lay(bridge.from, bridge.to, across(-60, 60)), mat.gully);
    backdrop(lay(bridge.from - 1.5, bridge.to + 1.5, across(-deck, deck), 2), mat.plank);
    const gaps: THREE.BufferGeometry[] = [];
    for (let d = bridge.from - 1.5; d < bridge.to + 1.5; d += 1.5) gaps.push(lay(d, d + 0.14, across(-deck, deck)));
    backdrop(joined(gaps), mat.ruts);
  }

  // --- Road edges: a low bank of thrown-up earth down each side, broken where the water and the gully cross
  const breaks = [
    hasWater ? [water.from, water.to] : null,
    hasBridge ? [bridge.from, bridge.to] : null,
    ...patches.filter((p) => p.kind === 'splash' || p.kind === 'grid').map((p) => [p.from, p.to]),
  ]
    .filter((b) => b !== null)
    .sort((a, b) => a[0]! - b[0]!);
  const banks: [number, number][] = [];
  let begin = from;
  for (const [a, b] of breaks) {
    banks.push([begin, a!]);
    begin = b!;
  }
  banks.push([begin, to]);
  for (const side of [-1, 1]) {
    const bank: [number, number][] = [[half, 0], [half + 0.4, 0.24], [half + 1.0, 0]];
    const profile = side > 0 ? bank : bank.map(([x, y]) => [-x, y] as [number, number]).reverse();
    for (const [a, b] of banks) scene.add(new THREE.Mesh(shaded(lay(a, b, profile), false), mat.berm));
  }

  // --- The bush: every tree, rock and tuft is one of a few simple shapes, drawn many times
  const bush = growScenery(stage, options.bush ?? NAIVASHA_BUSH, QUALITY[quality].bush);
  const spot = new THREE.Object3D();
  const tint = new THREE.Color();
  const many = <T>(geometry: THREE.BufferGeometry, material: THREE.Material, items: readonly T[], place: (item: T) => number): void => {
    if (!items.length) return;
    const mesh = new THREE.InstancedMesh(shaded(geometry), material, items.length);
    items.forEach((item, i) => {
      spot.rotation.set(0, 0, 0);
      const tone = place(item);
      spot.updateMatrix();
      mesh.setMatrixAt(i, spot.matrix);
      mesh.setColorAt(i, tint.setScalar(tone));
    });
    scene.add(mesh);
  };
  const roadRocks = stage.rocks.map((rock, i) => ({ ...rock, turn: i * 2.4, vary: 0.5 }));
  // From real models where the scenery has come (`bush3d.ts`); else a few simple shapes.
  const bush3d: Bush3D | null = env ? createBush3D(env, bush, roadRocks, growGrass(stage, QUALITY[quality].bush), renderer, (material, extra) => litByLamps(material, { extra }), antialias, quality === 'lite' ? 0.6 : 1) : null;
  if (bush3d) {
    scene.add(bush3d.group);
    litMaterials.push(...bush3d.materials);
  }
  else {
    const trunkHeight = (r: number) => 2.4 + r * 0.7;
    many(new THREE.CylinderGeometry(0.1, 0.17, 1, 5, 1, true).translate(0, 0.5, 0), mat.trunk, bush.trees, (tree) => {
      spot.position.set(tree.x, 0, tree.y);
      spot.rotation.y = tree.turn;
      spot.scale.set(1 + tree.r * 0.3, trunkHeight(tree.r), 1 + tree.r * 0.3);
      return 0.85 + tree.vary * 0.2;
    });
    // A thorn tree's crown is flat on top and wider than it is tall.
    many(new THREE.CylinderGeometry(1, 0.3, 0.34, 8).translate(0, 0.17, 0), mat.canopy, bush.trees, (tree) => {
      spot.position.set(tree.x, trunkHeight(tree.r) - 0.25, tree.y);
      spot.rotation.y = tree.turn;
      spot.scale.set(tree.r, tree.r * (0.7 + tree.vary * 0.3), tree.r * (0.85 + tree.vary * 0.15));
      return 0.84 + tree.vary * 0.22;
    });
    many(new THREE.IcosahedronGeometry(1, 0).scale(1, 0.62, 1).translate(0, 0.3, 0), mat.rock, [...bush.rocks, ...roadRocks], (rock) => {
      spot.position.set(rock.x, 0, rock.y);
      spot.rotation.y = rock.turn;
      spot.scale.set(rock.r * (0.8 + rock.vary * 0.5), rock.r * (0.7 + rock.vary * 0.5), rock.r);
      return 0.86 + rock.vary * 0.2;
    });
    many(new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0), mat.tuft, bush.tufts, (tuft) => {
      spot.position.set(tuft.x, 0, tuft.y);
      spot.rotation.y = tuft.turn;
      spot.scale.set(tuft.r * 0.8, 0.3 + tuft.vary * 0.5, tuft.r * 0.8);
      return 0.82 + tuft.vary * 0.26;
    });
  }

  // --- The bridge's rails: posts that funnel the road in, and a rail down each side of the deck
  if (hasBridge) {
    const posts: { x: number; y: number }[] = [];
    for (let d = bridge.from - bridge.taper; d <= bridge.to + bridge.taper; d += 3) {
      const { x, y, right } = roadFrame(stage, d);
      const out = roomAt(hazards, d, half) + 1.3;
      for (const side of [-1, 1]) posts.push({ x: x + right[0] * out * side, y: y + right[1] * out * side });
    }
    many(new THREE.BoxGeometry(0.2, 1.1, 0.2).translate(0, 0.55, 0), mat.post, posts, (p) => {
      spot.position.set(p.x, 0, p.y);
      spot.scale.setScalar(1);
      return 1;
    });
    for (const side of [-1, 1]) scene.add(new THREE.Mesh(shaded(lay(bridge.from - 1.5, bridge.to + 1.5, [[side * deck, 0.6], [side * deck, 0.95]], 2), false), mat.rail));
  }

  // --- Edge markers: a white post with a reflector every 25 metres down each side, where it is road and not water or a gap
  const markers: { x: number; y: number }[] = [];
  const gapAt = (d: number) => breaks.some(([a, b]) => d > a! - 3 && d < b! + 3) || (hasBridge && d > bridge.from - bridge.taper && d < bridge.to + bridge.taper);
  for (let d = stage.startAt + 20; d < stage.finishAt; d += 25) {
    if (gapAt(d)) continue;
    for (const side of [-1, 1]) markers.push(placeAt(stage, d, side * (half + 1.7)));
  }
  many(new THREE.BoxGeometry(0.14, 1, 0.14).translate(0, 0.5, 0), mat.marker, markers, (m) => {
    spot.position.set(m.x, 0, m.y);
    spot.scale.setScalar(1);
    return 1;
  });
  if (markers.length) {
    const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.18, 0.16).translate(0, 0.86, 0), mat.reflector, markers.length);
    markers.forEach((m, i) => {
      spot.position.set(m.x, 0, m.y);
      spot.rotation.set(0, 0, 0);
      spot.scale.setScalar(1);
      spot.updateMatrix();
      caps.setMatrixAt(i, spot.matrix);
    });
    scene.add(caps);
  }

  // --- The fence the cattle grid is a gap in: posts out into the grass both ways, and two strands of wire
  for (const patch of patches.filter((p) => p.kind === 'grid')) {
    const middle = (patch.from + patch.to) / 2;
    const posts: { x: number; y: number }[] = [];
    const wire: number[] = [];
    for (const side of [-1, 1]) {
      const line: { x: number; y: number }[] = [];
      for (let out = half + 1; out <= half + 60; out += 4) line.push(placeAt(stage, middle, side * out));
      posts.push(...line);
      for (const height of [0.6, 1.05]) for (let i = 0; i < line.length - 1; i++) wire.push(line[i]!.x, height, line[i]!.y, line[i + 1]!.x, height, line[i + 1]!.y);
    }
    many(new THREE.CylinderGeometry(0.07, 0.08, 1.2, 5).translate(0, 0.6, 0), mat.trunk, posts, (post) => {
      spot.position.set(post.x, 0, post.y);
      spot.scale.setScalar(1);
      return 0.9;
    });
    const strands = new THREE.BufferGeometry();
    strands.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    scene.add(new THREE.LineSegments(strands, mat.wire));
  }

  // --- Fallen branches: a bough in pieces from its butt on the verge to its tip on the road, with twigs and a few leaves
  for (const branch of hazards.branches ?? []) {
    const parts = branchParts(branch, half).map((part) => ({ ...placeAt(stage, part.along, part.across), r: part.r }));
    const wood: THREE.BufferGeometry[] = [];
    const leaves: THREE.BufferGeometry[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const piece = (a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry => {
      const way = b.clone().sub(a);
      const shape = new THREE.CylinderGeometry(r * 0.8, r, way.length(), 5);
      shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.normalize()));
      return shape.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    };
    for (let i = 0; i < parts.length - 1; i++) {
      const [p, q] = [parts[i]!, parts[i + 1]!];
      const a = new THREE.Vector3(p.x, p.r * 0.6, p.y);
      const b = new THREE.Vector3(q.x, q.r * 0.6, q.y);
      wood.push(piece(a, b, p.r * 0.55));
      // A twig off every other joint, up and out to alternate sides, with a tuft of leaves on its end.
      if (i % 2 === 0) {
        const out = new THREE.Vector3(q.y - p.y, 0, -(q.x - p.x)).normalize().multiplyScalar(i % 4 ? 0.8 : -0.8);
        const tip = b.clone().add(out).add(new THREE.Vector3(0, 0.6, 0));
        wood.push(piece(b, tip, 0.06));
        // A sphere, not an icosahedron: `joined` needs shapes with an index, and three builds polyhedra without one.
        leaves.push(new THREE.SphereGeometry(0.4, 5, 3).scale(1, 0.6, 1).translate(tip.x, tip.y, tip.z));
      }
    }
    scene.add(new THREE.Mesh(shaded(joined(wood)), mat.trunk));
    if (leaves.length) scene.add(new THREE.Mesh(shaded(joined(leaves)), mat.canopy));
  }

  // --- The animals: one shape for each kind, drawn for each animal of that kind on the stage
  const kinds: Record<'zebra' | Species, { shape: () => AnimalShape; pale: THREE.Material; dark: THREE.Material }> = {
    zebra: { shape: zebraShapes, pale: mat.zebra, dark: mat.stripe },
    giraffe: { shape: giraffeShapes, pale: mat.giraffe, dark: mat.giraffePatch },
    warthog: { shape: warthogShapes, pale: mat.warthog, dark: mat.warthogDark },
    ostrich: { shape: ostrichShapes, pale: mat.ostrichPale, dark: mat.ostrich },
    flamingo: { shape: flamingoShapes, pale: mat.flamingo, dark: mat.flamingoDark },
  };
  /** The real animals' movements, played only while they are shown, with where each was last, for its speed. */
  const movers = new Map<THREE.Object3D, { step: Placed['step']; x: number; y: number }>();
  const looks = new Looks((material, extra) => litByLamps(material, { extra }));
  let lastDrawn = performance.now();
  const counts: Record<'zebra' | Species, number> = { zebra: hazards.zebra.count, giraffe: 0, warthog: 0, ostrich: 0, flamingo: 0 };
  for (const group of hazards.animals ?? []) counts[group.kind] += group.count;
  const flocks = Object.fromEntries(
    (Object.keys(kinds) as ('zebra' | Species)[]).map((kind) => {
      if (!counts[kind]) return [kind, [] as THREE.Group[]];
      const { shape, pale, dark } = kinds[kind];
      // A real model of the animal where one has come (`envAssets.ts`), cloned for each; else its boxes.
      const real = env?.animals[kind];
      const made = real ? null : shape();
      return [
        kind,
        Array.from({ length: counts[kind] }, () => {
          const animal = new THREE.Group();
          // Turned to its heading first, then rolled about its own length when knocked over.
          animal.rotation.order = 'YXZ';
          if (real) {
            const placed = placeAnimal(real, kind, looks);
            animal.add(placed.object);
            movers.set(animal, { step: placed.step, x: NaN, y: NaN });
          } else animal.add(new THREE.Mesh(made!.pale, pale), new THREE.Mesh(made!.dark, dark));
          animal.visible = false;
          scene.add(animal);
          return animal;
        }),
      ];
    }),
  ) as Record<'zebra' | Species, THREE.Group[]>;
  litMaterials.push(...looks.materials);

  // --- The herds out on the plains, from real models: not on the lite level
  const plains3d: Plains3D | null = env && quality !== 'lite' && options.plains?.length ? createPlains(env, plainsOf(stage, options.plains, bush.trees), (material, extra) => litByLamps(material, { extra })) : null;
  if (plains3d) {
    scene.add(plains3d.group);
    litMaterials.push(...plains3d.materials);
  }

  // --- The gantries over the start, each split and the finish, with flags, barriers and tape, from real models
  const furniture: Furniture | null = env ? createFurniture(env, stage, (material, extra) => litByLamps(material, { extra }), (along) => groundAt(hazards, along)) : null;
  if (furniture) {
    scene.add(furniture.group);
    litMaterials.push(...furniture.materials);
  } else {
    // Without them, posts at the start, a chequered banner over the finish and a gold board at each split.
    const gate = (distance: number): THREE.Group => {
      const { x, y, ahead } = roadFrame(stage, distance);
      const group = new THREE.Group();
      group.position.set(x, 0, y);
      // Turned so the group's x runs along the road and its z across it.
      group.rotation.y = -Math.atan2(ahead[1], ahead[0]);
      scene.add(group);
      return group;
    };
    const reach = half + 1.5;
    const post = (parent: THREE.Group, side: number, height: number): void => {
      parent.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, height, 8).translate(0, height / 2, side * reach), mat.ink));
    };
    const start = gate(stage.startAt + START_GANTRY);
    for (const side of [-1, 1]) {
      post(start, side, 3.2);
      start.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.05).translate(0.45, 2.9, side * reach), mat.gold));
    }
    const finish = gate(stage.finishAt);
    for (const side of [-1, 1]) post(finish, side, 5.6);
    finish.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, reach * 2).translate(0, 5, 0), mat.paper));
    const tile = (reach * 2) / 34;
    const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.5, tile), mat.ink, 34);
    let placed = 0;
    for (let row = 0; row < 2; row++) {
      for (let i = row; i < 34; i += 2) {
        spot.position.set(0, 4.75 + row * 0.5, -reach + (i + 0.5) * tile);
        spot.rotation.set(0, 0, 0);
        spot.scale.setScalar(1);
        spot.updateMatrix();
        tiles.setMatrixAt(placed++, spot.matrix);
      }
    }
    finish.add(tiles);
    // A gate at each split: two posts and a gold board across the road, so a sector ends somewhere you can see.
    for (const at of stage.checkpoints) {
      const split = gate(at);
      split.position.y = groundAt(hazards, at);
      for (const side of [-1, 1]) post(split, side, 4.6);
      split.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, reach * 2).translate(0, 4.25, 0), mat.gold));
    }
  }

  // --- The car: the model of the STI (`carModel.ts`) at road size, or a stand-in if it could not be had
  const model = options.car ?? null;
  const car = model ? createStageCar(model) : standInCar();
  car.group.scale.setScalar(UNIT);
  // Turn to the heading first, then dip the nose, then lean.
  car.group.rotation.order = 'YXZ';
  scene.add(car.group);

  // The ghost: the same car again, see-through. It cannot be hit.
  const ghost = model ? createGhost(model, GHOST_OPACITY) : standInGhost(GHOST_OPACITY);
  ghost.group.scale.setScalar(UNIT);
  ghost.group.rotation.order = 'YXZ';
  ghost.group.visible = false;
  scene.add(ghost.group);

  // --- Dust
  const dustShape = new THREE.BufferGeometry();
  const dustAt = new THREE.BufferAttribute(new Float32Array(mostDust * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const dustWidth = new THREE.BufferAttribute(new Float32Array(mostDust), 1).setUsage(THREE.DynamicDrawUsage);
  const dustFade = new THREE.BufferAttribute(new Float32Array(mostDust), 1).setUsage(THREE.DynamicDrawUsage);
  dustShape.setAttribute('position', dustAt);
  dustShape.setAttribute('width', dustWidth);
  dustShape.setAttribute('fade', dustFade);
  const dustWet = new THREE.BufferAttribute(new Float32Array(mostDust), 1).setUsage(THREE.DynamicDrawUsage);
  dustShape.setAttribute('wet', dustWet);
  dustShape.setDrawRange(0, 0);
  const dust = new THREE.Points(dustShape, mat.dust);
  dust.frustumCulled = false;
  dust.renderOrder = 5;
  scene.add(dust);

  // --- The sun and the sky's light, and the car's shadow from the sun, on the ground and on the car itself.
  // Which of the car's parts cast it and take it is the car's to say (`carModel.ts`); the stand-in casts none.
  const sunlight = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(sunlight, sunlight.target);
  if (casts) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Drawn once a frame (in `draw`), for every picture drawn in it: the water's reflection and the stage.
    renderer.shadowMap.autoUpdate = false;
    sunlight.castShadow = true;
    const { shadow } = sunlight;
    shadow.mapSize.setScalar(SHADOW.size);
    shadow.radius = SHADOW.soft;
    shadow.bias = SHADOW.bias;
    shadow.normalBias = SHADOW.normalBias;
    Object.assign(shadow.camera, { left: -SHADOW.reach, right: SHADOW.reach, top: SHADOW.reach, bottom: -SHADOW.reach, near: 1, far: SHADOW.away * 2 });
    shadow.camera.updateProjectionMatrix();
  }

  // --- The car's lamps, glowing
  const glowShape = new THREE.BufferGeometry();
  const glowAt = new THREE.BufferAttribute(new Float32Array(LAMPS.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const glowFacing = new THREE.BufferAttribute(new Float32Array(LAMPS.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
  glowShape.setAttribute('position', glowAt);
  glowShape.setAttribute('facing', glowFacing);
  glowShape.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(LAMPS.length * 3), 3));
  const glows = new THREE.Points(glowShape, glowMaterial());
  glows.frustumCulled = false;
  glows.renderOrder = 6;
  glows.visible = false;
  scene.add(glows);

  // --- The headlights' beams in the night air: two soft cones from the lamps, brightest near them
  const cones = new THREE.Mesh(
    joined(
      [-0.6, 0.6].map((side) =>
        new THREE.ConeGeometry(CONE.radius, CONE.length, 18, 1, true)
          .translate(0, -CONE.length / 2, 0)
          .rotateZ(Math.PI / 2 - CONE.dip)
          .translate(0, 0, side),
      ),
    ),
    coneMaterial(),
  );
  cones.geometry.computeVertexNormals();
  cones.frustumCulled = false;
  cones.renderOrder = 7;
  cones.visible = false;
  cones.rotation.order = 'YXZ';
  scene.add(cones);

  // --- The water's reflection: the scene again from under the water, without the ground, into a small picture
  const GROUND = 1;
  camera.layers.enable(GROUND);
  scene.traverse((object) => {
    const { material } = object as THREE.Mesh;
    if (!material || Array.isArray(material) || !onGround.has(material)) return;
    object.layers.set(GROUND);
    object.receiveShadow = casts;
  });
  /** Where the water is: the middle of the ford and of every splash. */
  const pools = [...(hasWater ? [(water.from + water.to) / 2] : []), ...patches.filter((p) => p.kind === 'splash').map((p) => (p.from + p.to) / 2)].map((d) => roadFrame(stage, d));
  const below = new THREE.PerspectiveCamera();
  const mirrored = reflection && pools.length ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null;
  mirror.mirrorMap.value = mirrored?.texture ?? null;

  // --- What the car's paint and the stage's shiny things reflect: the stage's own sky, made into an
  // environment whenever its colours or the time of day change.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyBox = new THREE.Scene();
  const skyGround = new THREE.MeshBasicMaterial();
  skyBox.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat.sky), new THREE.Mesh(new THREE.CircleGeometry(95, 24).rotateX(-Math.PI / 2).translate(0, -1.2, 0), skyGround));
  /** The sky as the car sees it, and as the stage is lit by it. */
  let environments: THREE.WebGLRenderTarget[] = [];
  /** The light of the time of day: dusk until `setLight` says otherwise. */
  let sky = SKIES.dusk;

  let themeScope: Element | undefined;
  let haze = new THREE.Color();
  let revealing = false;
  const applyTheme = (scope?: Element): void => {
    themeScope = scope ?? themeScope;
    const css = getComputedStyle(themeScope instanceof Element && themeScope.isConnected ? themeScope : document.documentElement);
    const token = (name: string) => new THREE.Color(css.getPropertyValue(name).trim());
    haze = token('--haze');
    fog.color = haze;
    // On the way in the sheet shows through wherever the stage has not come yet.
    scene.background = revealing ? null : haze;
    reveal.revealInk.value = token('--ink');
    mat.sky.uniforms.top!.value = token('--sky');
    mat.sky.uniforms.haze!.value = haze;
    mat.sky.uniforms.sun!.value = token('--sun');
    // Hills pale with distance, towards the colour of the air.
    mat.farHills.color = token('--hills').lerp(haze, 0.72);
    mat.nearHills.color = token('--hills').lerp(haze, 0.45);
    mat.savannah.color = token('--savannah');
    mat.verge.color = mat.ruts.color = mat.berm.color = mat.washout.color = token('--murram-edge');
    mat.road.color = token('--murram');
    mat.paperLine.color = mat.paper.color = token('--paper');
    mat.inkLine.color = mat.ink.color = token('--ink');
    mat.trunk.color = token('--bark');
    mat.canopy.color = token('--acacia');
    mat.rock.color = token('--rock');
    mat.tuft.color = token('--scrub');
    mat.gold.color = token('--gold');
    mat.dust.uniforms.color!.value = token('--dust');
    mat.dust.uniforms.spray!.value = token('--spray');
    mat.water.color = token('--water');
    mat.gully.color = token('--stage-shade');
    mat.plank.color = token('--plank');
    mat.post.color = token('--paper');
    mat.rail.color = token('--ink');
    mat.zebra.color = token('--zebra');
    mat.stripe.color = token('--stripe');
    mat.giraffe.color = token('--giraffe');
    mat.giraffePatch.color = token('--giraffe-patch');
    mat.warthog.color = token('--warthog');
    mat.warthogDark.color = token('--warthog-dark');
    mat.ostrich.color = token('--ostrich');
    mat.ostrichPale.color = token('--ostrich-pale');
    mat.flamingo.color = token('--flamingo');
    mat.flamingoDark.color = token('--flamingo-dark');
    mat.grass.color = token('--verge-grass');
    mat.sand.color = token('--sand');
    mat.sandRipple.color = token('--sand-ripple');
    mat.mud.color = token('--mud');
    mat.puddle.color = token('--water');
    mat.steel.color = token('--metal');
    mat.wire.color = token('--ink');
    mat.kerbRed.color = token('--kerb');
    mat.kerbWhite.color = token('--kerb-white');
    mat.marker.color = token('--marker');
    mat.reflector.color = token('--reflector');
    const tints = glowShape.getAttribute('tint') as THREE.BufferAttribute;
    const [head, tail] = [token('--sun').lerp(new THREE.Color(1, 1, 1), 0.6).multiplyScalar(6), token('--tail-glow').multiplyScalar(2.5)];
    LAMPS.forEach(([, , , way], i) => {
      const { r, g, b } = way > 0 ? head : tail;
      tints.setXYZ(i, r, g, b);
    });
    tints.needsUpdate = true;
    sunlight.color = token('--sun');
    skyGround.color = mat.savannah.color.clone().multiplyScalar(0.55);
    // The photographed sky as bright on average as the drawn one it shows over.
    mat.sky.uniforms.photoExposure!.value = brightness(token('--sky').multiplyScalar(0.65).add(haze.clone().multiplyScalar(0.35)));
    bush3d?.applyTheme(token);
    relight();
    // On the earth the car's shadow is brown, not the blue it casts on the drawing sheet.
    car.applyTheme((name) => token(name === '--ground-shade' ? '--stage-shade' : name));
    ghost.applyTheme((name) => token(name === '--ground-shade' ? '--stage-shade' : name));
  };
  applyTheme();

  /**
   * The sky as an environment for what reflects it, and the light it throws: set so the flat ground comes out
   * near its own colour, as a share of how bright the sky is, so a dark night sky lights as much as a bright one.
   */
  function relight(): void {
    const show = reveal.farShow.value;
    reveal.farShow.value = 1;
    const tones = mat.sky.uniforms;
    const real = { top: tones.top!.value as THREE.Color, haze: tones.haze!.value as THREE.Color, sun: tones.sun!.value as THREE.Color, ground: skyGround.color };
    const forCar = pmrem.fromScene(skyBox, 0.02, 0.1, 400);
    // The stage is lit by the same sky with most of its colour taken out, so each thing's own colour shows
    // through it rather than the sky's: an orange dusk would otherwise turn the road orange twice over.
    const grey = (colour: THREE.Color): THREE.Color => colour.clone().lerp(new THREE.Color().setScalar(brightness(colour)), SKY_GREY);
    // Without the sun's disc and glow, too, which the sun's own light already gives: at night the moon would
    // otherwise light the stage many times over, as the sky's light is scaled up to make up for a dark sky.
    const glow = tones.sunGlow!.value as number;
    [tones.top!.value, tones.haze!.value, tones.sun!.value, skyGround.color] = [grey(real.top), grey(real.haze), grey(real.top), grey(real.ground)];
    tones.sunGlow!.value = 1;
    tones.photoGrey!.value = SKY_GREY;
    const forStage = pmrem.fromScene(skyBox, 0.02, 0.1, 400);
    [tones.top!.value, tones.haze!.value, tones.sun!.value, skyGround.color] = [real.top, real.haze, real.sun, real.ground];
    tones.sunGlow!.value = glow;
    tones.photoGrey!.value = 0;
    reveal.farShow.value = show;
    for (const old of environments) old.dispose();
    environments = [forCar, forStage];
    scene.environment = forCar.texture;
    const bright = Math.max(0.002, brightness(real.top.clone().multiplyScalar(0.65).add(real.haze.clone().multiplyScalar(0.35))));
    for (const m of litMaterials) {
      m.envMap = forStage.texture;
      m.envMapIntensity = sky.skylight / bright;
    }
    // Water mirrors the sky itself, in its own colours, over its own colour.
    for (const m of [mat.water, mat.puddle]) {
      m.envMap = forCar.texture;
      m.envMapIntensity = 0.6;
    }
  }

  /** The time of day whose photographed sky is wanted: one that comes after another was asked for is not shown. */
  let wanted: Light | null = null;
  let gone = false;
  const showPhoto = (light: Light): void => {
    const tones = mat.sky.uniforms;
    tones.photoOn!.value = 0;
    wanted = light;
    if (!env || !photoSky(quality)) return;
    void skyFor(light).then((photo) => {
      if (!photo || wanted !== light || gone) return;
      const from = new THREE.Vector3(...env.skies[light].sun).normalize();
      tones.photo!.value = photo;
      tones.photoOn!.value = PHOTO_SHARE;
      tones.photoTurn!.value = Math.atan2(from.z, from.x) - Math.atan2(SUN.z, SUN.x);
      (tones.photoSun!.value as THREE.Vector2).set(Math.asin(from.y), Math.asin(SUN.y));
      relight();
    });
  };

  const setLight = (light: Light): void => {
    sky = SKIES[light];
    SUN.set(...sky.sun).normalize();
    bush3d?.setSun(SUN, TREE_SHADE[light]);
    showPhoto(light);
    fog.near = sky.fog.near;
    fog.far = sky.fog.far;
    sunlight.position.copy(SUN).multiplyScalar(100);
    sunlight.intensity = sky.sunlight;
    mat.sky.uniforms.sunGlow!.value = sky.sunGlow;
    reflectorGain.value = sky.dark ? 40 : 9;
    picture.setGrade(sky.grade);
  };
  setLight('dusk');

  const drawn = new THREE.Vector2();
  const fitPost = (): void => {
    renderer.getDrawingBufferSize(drawn);
    picture.setSize(drawn.x, drawn.y);
  };
  const setScale = (share: number): void => {
    if (share === scale) return;
    scale = share;
    renderer.setPixelRatio(drawnRatio(quality, window.devicePixelRatio, scale));
    fitPost();
  };

  const resize = (width: number, height: number): void => {
    renderer.setSize(width, height, false);
    fitPost();
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  };

  const size = new THREE.Vector2();
  const draw = (view: View): void => {
    const { car: at, eye, target } = view;
    car.group.position.set(at.x, view.lift, at.y);
    car.group.rotation.set(view.dive, Math.PI / 2 - at.heading, view.lean);
    car.setSteer(view.steer * FULL_LOCK);
    car.setRolled(view.rolled / UNIT);
    car.setAir(view.air / UNIT);
    car.setLamps(view.lamps, view.braking);
    const mode = view.camera ?? 'close';
    const near = onBoard(mode) ? NEAR.onBoard : NEAR.outside;
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }

    ghost.group.visible = view.ghost !== null;
    if (view.ghost) {
      ghost.group.position.set(view.ghost.x, view.ghost.height, view.ghost.y);
      ghost.group.rotation.set(0, Math.PI / 2 - view.ghost.heading, 0);
    }

    camera.position.set(eye.x, eye.height, eye.y);
    camera.lookAt(target.x, target.height, target.y);
    const [sx, sy] = view.shift ?? [0, 0];
    if (sx || sy) {
      const { width, height } = renderer.getSize(size);
      camera.setViewOffset(width, height, sx * width, sy * height, width, height);
    } else if (camera.view?.enabled) camera.clearViewOffset();
    if (camera.fov !== view.fov) {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
    }
    surround.position.set(eye.x, 0, eye.y);
    bush3d?.update(eye.x, eye.y);

    // The headlights: from the nose, the way the car points.
    const [ax, ay] = [Math.cos(at.heading), Math.sin(at.heading)];
    lamp.lampOn.value = view.lamps;
    lamp.lampAt.value.set(at.x + ax * 2.1, view.lift + 0.7, at.y + ay * 2.1);
    lamp.lampAhead.value.set(ax, ay);

    const used: Record<string, number> = {};
    for (const where of view.animals) {
      const animal = flocks[where.kind][(used[where.kind] = (used[where.kind] ?? -1) + 1)];
      if (!animal) continue;
      animal.visible = true;
      // A small bob as it goes; one knocked aside says how high it is itself.
      animal.position.set(where.x, where.lift ?? Math.abs(Math.sin((where.x + where.y) * 1.7)) * 0.06, where.y);
      animal.rotation.set(where.roll ?? 0, -where.heading, 0);
      animal.userData.down = Boolean(where.roll);
    }
    for (const [kind, flock] of Object.entries(flocks)) for (let i = (used[kind] ?? -1) + 1; i < flock.length; i++) flock[i]!.visible = false;
    const now = performance.now();
    const step = Math.min(0.1, (now - lastDrawn) / 1000);
    lastDrawn = now;
    for (const [animal, mover] of movers) {
      // One knocked over lies still.
      if (!animal.visible || animal.userData.down) continue;
      // Its walk played at the pace it is going over the ground.
      const speed = step > 0 && Number.isFinite(mover.x) ? Math.hypot(animal.position.x - mover.x, animal.position.z - mover.y) / step : 0;
      [mover.x, mover.y] = [animal.position.x, animal.position.z];
      mover.step(speed, step);
    }
    plains3d?.update(step, eye.x, eye.y);
    furniture?.update(step, eye.x, eye.y);

    const count = Math.min(view.dust.length, mostDust);
    for (let i = 0; i < count; i++) {
      const puff = view.dust[i]!;
      dustAt.setXYZ(i, puff.x, puff.height, puff.y);
      dustWidth.setX(i, puff.width);
      dustFade.setX(i, puff.fade);
      dustWet.setX(i, puff.wet);
    }
    dustAt.needsUpdate = dustWidth.needsUpdate = dustFade.needsUpdate = dustWet.needsUpdate = true;
    dustShape.setDrawRange(0, count);
    const pixels = canvas.height / (2 * Math.tan((view.fov * Math.PI) / 360));
    mat.dust.uniforms.pixels!.value = pixels;

    // The sun stands off over the car, so the shadow's map follows it, and the map is drawn again for this frame.
    sunlight.target.position.set(at.x, view.lift, at.y);
    sunlight.position.copy(SUN).multiplyScalar(SHADOW.away).add(sunlight.target.position);
    renderer.shadowMap.needsUpdate = casts;
    // The lamps, seen from outside the car. Not on the way in, where they would light the sheet.
    glows.visible = view.lamps > 0 && near === NEAR.outside && !revealing;
    if (glows.visible) {
      LAMPS.forEach(([along, right, up, way], i) => {
        glowAt.setXYZ(i, at.x + ax * along - ay * right, view.lift + up, at.y + ay * along + ax * right);
        glowFacing.setXYZ(i, ax * way, 0, ay * way);
      });
      glowAt.needsUpdate = glowFacing.needsUpdate = true;
      const uniforms = (glows.material as THREE.ShaderMaterial).uniforms;
      uniforms.pixels!.value = pixels;
      uniforms.brightness!.value = Math.max(0.2, view.lamps);
    }

    // The beams in the air, at night with the lamps on. Not on the way in, where they would light the sheet.
    cones.visible = shafts && sky.dark && view.lamps >= 1 && !revealing;
    if (cones.visible) {
      cones.position.set(at.x + ax * 2.2, view.lift + 0.66, at.y + ay * 2.2);
      cones.rotation.set(0, -at.heading, 0);
    }

    renderer.info.reset();
    camera.updateMatrixWorld();
    // The water, reflecting, when the car is near it: faded in from 140 m to 90 m.
    const nearest = Math.min(Infinity, ...pools.map((p) => Math.hypot(p.x - eye.x, p.y - eye.y)));
    mirror.mirrorOn.value = mirrored && !revealing ? 1 - THREE.MathUtils.smoothstep(nearest, 90, 140) : 0;
    if (mirrored && mirror.mirrorOn.value > 0) reflect(mirrored);

    // The sun's shafts: where the sun is on the screen, and how squarely the camera faces it.
    if (shafts && sky.shafts > 0) {
      sunOnScreen.copy(SUN).multiplyScalar(1000).add(camera.position).project(camera);
      const facing = camera.getWorldDirection(sunWay).dot(SUN);
      picture.setSun(sunOnScreen.x * 0.5 + 0.5, sunOnScreen.y * 0.5 + 0.5, sky.shafts * THREE.MathUtils.smoothstep(facing, 0.1, 0.6));
    } else picture.setSun(0, 0, 0);
    // On the way in there is no glow: the sheet shows through, and a glow there would light it.
    picture.render(scene, camera, !revealing);
  };

  const sunOnScreen = new THREE.Vector3();
  const sunWay = new THREE.Vector3();
  /** The scene from under the water's surface (flat, at the height of the ground), into `into`: as Reflector in three's examples. */
  const reflect = (into: THREE.WebGLRenderTarget): void => {
    const width = Math.max(1, drawn.x >> 2);
    const height = Math.max(1, drawn.y >> 2);
    if (into.width !== width || into.height !== height) into.setSize(width, height);
    // The camera turned over in the water: its place, the way it looks and its up all mirrored in the surface.
    const way = camera.getWorldDirection(sunWay);
    below.position.set(camera.position.x, -camera.position.y, camera.position.z);
    below.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    below.up.y = -below.up.y;
    below.lookAt(below.position.x + way.x, below.position.y - way.y, below.position.z + way.z);
    below.updateMatrixWorld();
    below.projectionMatrix.copy(camera.projectionMatrix);
    below.projectionMatrix.elements[8]! *= -1;
    below.projectionMatrix.elements[12]! *= -1;
    mirror.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
    const shown = mirror.mirrorOn.value;
    mirror.mirrorOn.value = 0;
    renderer.setRenderTarget(into);
    renderer.render(scene, below);
    mirror.mirrorOn.value = shown;
  };

  // Have the shaders ready before the first frame, so the cut into the stage does not stutter: those of
  // what is hidden at first too (the animals, the lamps' glow and beams), and the picture's own steps.
  const opening = roadFrame(stage, stage.startAt);
  bush3d?.update(opening.x, opening.y);
  const hidden = [glows, cones, ...Object.values(flocks).flat()];
  for (const object of hidden) object.visible = true;
  renderer.compile(scene, camera);
  for (const object of hidden) object.visible = false;
  picture.warm();
  // The water's reflection too: drawn once now, not first as the car comes near the water.
  if (mirrored) reflect(mirrored);

  const setReveal = (reach: number, at: { x: number; y: number } = { x: 0, y: 0 }, farShow = 1): void => {
    const whole = !Number.isFinite(reach);
    reveal.revealR.value = whole ? 1e6 : Math.max(0, reach);
    reveal.revealAt.value.set(at.x, at.y);
    reveal.farShow.value = whole ? 1 : Math.min(1, Math.max(0, farShow));
    // The fence wire is a line, which cannot dissolve: it waits for the whole stage.
    mat.wire.visible = whole;
    if (revealing === !whole) return;
    revealing = !whole;
    scene.background = revealing ? null : haze;
    renderer.setClearColor(haze, revealing ? 0 : 1);
  };

  const dispose = (): void => {
    scene.traverse((object) => {
      const { geometry, material } = object as THREE.Mesh;
      geometry?.dispose();
      for (const m of material === undefined ? [] : Array.isArray(material) ? material : [material]) m.dispose();
    });
    for (const old of environments) old.dispose();
    gone = true;
    bush3d?.dispose();
    plains3d?.dispose();
    furniture?.dispose();
    looks.dispose();
    mirrored?.dispose();
    mirror.mirrorMap.value = null;
    pmrem.dispose();
    skyBox.traverse((object) => (object as THREE.Mesh).geometry?.dispose());
    skyGround.dispose();
    picture.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  const stats = (): WorldStats => {
    const { calls, triangles } = renderer.info.render;
    const gl = renderer.getContext();
    return { calls, triangles, width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, quality, scale };
  };

  for (const [name, material] of Object.entries(mat)) material.name ||= name;
  const census = (): CensusRow[] => {
    const owner = (object: THREE.Object3D): string => {
      for (let at: THREE.Object3D | null = object; at; at = at.parent) {
        if (at === car.group) return 'car';
        if (at === ghost.group) return 'ghost';
        if (at === surround) return 'surround';
        if (Object.values(flocks).some((flock) => flock.includes(at as THREE.Group))) return 'animal';
      }
      return 'stage';
    };
    const key = (object: THREE.Object3D, material: THREE.Material) => `${owner(object)} · ${material.name || material.type} · ${object.type}`;
    const rows = new Map<string, CensusRow>();
    const row = (what: string): CensusRow => rows.get(what) ?? rows.set(what, { what, calls: 0, triangles: 0, shown: 0 }).get(what)!;
    scene.traverseVisible((object) => {
      const { material } = object as THREE.Mesh;
      if (material) for (const one of Array.isArray(material) ? material : [material]) row(key(object, one)).shown++;
    });
    const drawOne = renderer.renderBufferDirect;
    renderer.renderBufferDirect = (...args) => {
      const before = renderer.info.render.triangles;
      drawOne.apply(renderer, args);
      const counted = row(key(args[4], args[3]));
      counted.calls++;
      counted.triangles += renderer.info.render.triangles - before;
    };
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.renderBufferDirect = drawOne;
    }
    return [...rows.values()].sort((a, b) => b.calls - a.calls || b.shown - a.shown);
  };

  return { canvas, resize, applyTheme, setLight, draw, setReveal, mostDust, setScale, stats, census, dispose };
}

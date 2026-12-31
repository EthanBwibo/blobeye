/**
 * The stage's last steps before the screen: the scene is drawn into a picture of its own, in linear light and
 * with room above white, then what is brighter than white glows (bloom), and the whole is tone mapped and
 * graded for the time of day. Part of the game's chunk.
 *
 * The bloom is a small chain of halvings and doublings (the "dual filter"), five steps down and four up:
 * ten cheap draws, most of them on small pictures. Without bloom it is one draw.
 */
import * as THREE from 'three';
import type { Grade } from './light';

/** Steps down in the bloom: each half the size of the one before, the first half the screen. */
const BLOOM_STEPS = 5;

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

/** Down a step: the middle and the four corners of a texel, so each step blurs as it halves. The first keeps only what is brighter than white. */
const DOWN = `
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float threshold;
  varying vec2 vUv;
  vec3 bright(vec3 c) {
    if (threshold <= 0.0) return c;
    float most = max(c.r, max(c.g, c.b));
    return c * max(0.0, most - threshold) / max(most, 1e-4);
  }
  void main() {
    vec3 sum = bright(texture2D(source, vUv).rgb) * 4.0;
    sum += bright(texture2D(source, vUv - texel).rgb);
    sum += bright(texture2D(source, vUv + texel).rgb);
    sum += bright(texture2D(source, vUv + vec2(texel.x, -texel.y)).rgb);
    sum += bright(texture2D(source, vUv - vec2(texel.x, -texel.y)).rgb);
    gl_FragColor = vec4(sum / 8.0, 1.0);
  }`;

/** Up a step: a tent of eight taps, added to the step it lands on. */
const UP = `
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(source, vUv + vec2(-texel.x * 2.0, 0.0)).rgb;
    sum += texture2D(source, vUv + vec2(-texel.x, texel.y)).rgb * 2.0;
    sum += texture2D(source, vUv + vec2(0.0, texel.y * 2.0)).rgb;
    sum += texture2D(source, vUv + vec2(texel.x, texel.y)).rgb * 2.0;
    sum += texture2D(source, vUv + vec2(texel.x * 2.0, 0.0)).rgb;
    sum += texture2D(source, vUv + vec2(texel.x, -texel.y)).rgb * 2.0;
    sum += texture2D(source, vUv + vec2(0.0, -texel.y * 2.0)).rgb;
    sum += texture2D(source, vUv + vec2(-texel.x, -texel.y)).rgb * 2.0;
    gl_FragColor = vec4(sum / 12.0, 1.0);
  }`;

/**
 * The picture as it reaches the screen: the glow added, tone mapped (Khronos PBR Neutral, which leaves colours
 * below white nearly as they are, so the stage's colours survive), then graded: lift, gamma and gain on each
 * channel, saturation, and a little darkening at the corners. The picture's alpha is kept, for the way in.
 */
const FINAL = `
  uniform sampler2D scene;
  uniform sampler2D glow;
  uniform float glowing;
  uniform vec3 lift;
  uniform vec3 gamma;
  uniform vec3 gain;
  uniform float saturation;
  uniform float vignette;
  varying vec2 vUv;
  #include <tonemapping_pars_fragment>
  void main() {
    vec4 seen = texture2D(scene, vUv);
    vec3 c = seen.rgb + texture2D(glow, vUv).rgb * glowing;
    c = NeutralToneMapping(c);
    c = pow(max(c * gain + lift * (1.0 - c), 0.0), 1.0 / gamma);
    float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(grey), c, saturation);
    vec2 off = vUv - 0.5;
    c *= 1.0 - vignette * smoothstep(0.2, 0.75, dot(off, off) * 2.0);
    gl_FragColor = vec4(c, seen.a);
    #include <colorspace_fragment>
  }`;

export interface Post {
  /** Draw `scene` through the bloom and the grade to the screen. */
  render(scene: THREE.Scene, camera: THREE.Camera, glow: boolean): void;
  /** Match the screen's drawing size, in pixels. */
  setSize(width: number, height: number): void;
  setGrade(grade: Grade): void;
  /**
   * Draw every step once, into the pictures each draws into, so the graphics card has built their shaders
   * before the first frame that needs them. `compile` is not enough: some cards only build a shader on its
   * first draw.
   */
  warm(): void;
  dispose(): void;
}

export function createPost(renderer: THREE.WebGLRenderer, { bloom, samples }: { bloom: boolean; samples: number }): Post {
  // Room above white needs pictures of half floats; a graphics card that cannot draw into them gets bytes, and no glow to speak of.
  const extensions = renderer.extensions;
  const type = extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const target = (width: number, height: number, depth: boolean, msaa = 0) =>
    new THREE.WebGLRenderTarget(width, height, { type, depthBuffer: depth, samples: msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const picture = target(1, 1, true, samples);
  const steps = bloom ? Array.from({ length: BLOOM_STEPS }, () => target(1, 1, false)) : [];

  // One triangle that covers the screen.
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const camera = new THREE.Camera();
  const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending): THREE.Mesh => {
    const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, blending, depthTest: false, depthWrite: false, toneMapped: false }));
    mesh.frustumCulled = false;
    return mesh;
  };
  const down = quad(DOWN, { source: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1 } });
  const up = quad(UP, { source: { value: null }, texel: { value: new THREE.Vector2() } }, THREE.AdditiveBlending);
  const final = quad(FINAL, {
    scene: { value: picture.texture },
    glow: { value: steps[0]?.texture ?? null },
    glowing: { value: 0 },
    toneMappingExposure: { value: 1 },
    lift: { value: new THREE.Vector3() },
    gamma: { value: new THREE.Vector3(1, 1, 1) },
    gain: { value: new THREE.Vector3(1, 1, 1) },
    saturation: { value: 1 },
    vignette: { value: 0 },
  });
  const u = (mesh: THREE.Mesh) => (mesh.material as THREE.ShaderMaterial).uniforms;
  let strength = 0;

  const setSize = (width: number, height: number): void => {
    picture.setSize(Math.max(1, width), Math.max(1, height));
    steps.forEach((step, i) => step.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1))));
  };

  const pass = (mesh: THREE.Mesh, into: THREE.WebGLRenderTarget | null): void => {
    renderer.setRenderTarget(into);
    renderer.render(mesh, camera);
  };

  const render = (scene: THREE.Scene, view: THREE.Camera, glow: boolean): void => {
    renderer.setRenderTarget(picture);
    renderer.render(scene, view);
    const glowing = glow && steps.length > 0 && strength > 0;
    if (glowing) {
      const autoClear = renderer.autoClear;
      let from: THREE.WebGLRenderTarget = picture;
      steps.forEach((step, i) => {
        u(down).source!.value = from.texture;
        u(down).texel!.value.set(1 / from.width, 1 / from.height);
        u(down).threshold!.value = i === 0 ? 1 : 0;
        pass(down, step);
        from = step;
      });
      // Back up, each step added onto the larger one below it.
      renderer.autoClear = false;
      for (let i = steps.length - 1; i > 0; i--) {
        const [small, large] = [steps[i]!, steps[i - 1]!];
        u(up).source!.value = small.texture;
        u(up).texel!.value.set(1 / small.width, 1 / small.height);
        pass(up, large);
      }
      renderer.autoClear = autoClear;
    }
    u(final).glowing!.value = glowing ? strength : 0;
    pass(final, null);
  };

  const setGrade = (grade: Grade): void => {
    const f = u(final);
    f.lift!.value.set(...grade.lift);
    f.gamma!.value.set(...grade.gamma);
    f.gain!.value.set(...grade.gain);
    f.saturation!.value = grade.saturation;
    f.vignette!.value = grade.vignette;
    strength = grade.bloom;
  };

  const dispose = (): void => {
    picture.dispose();
    for (const step of steps) step.dispose();
    shape.dispose();
    for (const mesh of [down, up, final]) (mesh.material as THREE.Material).dispose();
  };

  const warm = (): void => {
    if (steps.length > 1) {
      u(down).source!.value = picture.texture;
      pass(down, steps[0]!);
      u(up).source!.value = steps[1]!.texture;
      pass(up, steps[0]!);
    }
    // The picture is still empty, so this draws nothing that can be seen.
    pass(final, null);
  };

  return { render, setSize, setGrade, warm, dispose };
}

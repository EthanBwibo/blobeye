import * as THREE from 'three';

/** How small the glow is drawn against the picture, how far it spreads, and how bright it is laid back on. */
const GLOW = { shrink: 4, spread: [1, 2.2], strength: 1.6 } as const;

export interface Glow {
  /** Draw the glowing things as `camera` sees them, soften them and add them over the frame already drawn. */
  render(camera: THREE.Camera): void;
  /** Call after the renderer changes size. */
  resize(): void;
}

const quad = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  .setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

/**
 * Bloom for the few things that glow, and only them: they are drawn alone into a small picture, which is
 * blurred and added over the frame. Nothing else is drawn twice, and the canvas keeps its own smoothing. The
 * canvas is see-through, so the glow also adds to its alpha: it shows over the paper behind, too.
 */
export function createGlow(renderer: THREE.WebGLRenderer, sources: readonly THREE.Mesh[]): Glow {
  // A stand-in for each glowing thing, in a scene of their own, so drawing them does not walk the whole scene.
  const glowing = new THREE.Scene();
  const standIns = sources.map((source) => {
    const standIn = new THREE.Mesh(source.geometry, source.material);
    standIn.matrixAutoUpdate = false;
    standIn.matrixWorldAutoUpdate = false;
    glowing.add(standIn);
    return standIn;
  });
  const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  // The glowing things are flat discs and spheres seen from outside: they need no depth to be drawn alone.
  const [drawn, across] = [target(), target()];
  const blur = new THREE.ShaderMaterial({
    uniforms: { picture: { value: null }, step: { value: new THREE.Vector2() } },
    vertexShader: VERTEX,
    fragmentShader: `
      uniform sampler2D picture;
      uniform vec2 step;
      varying vec2 vUv;
      void main() {
        // Nine taps of a Gaussian, read as five with the hardware's blending between texels.
        vec4 sum = texture2D(picture, vUv) * 0.2270270270;
        sum += (texture2D(picture, vUv + step * 1.3846153846) + texture2D(picture, vUv - step * 1.3846153846)) * 0.3162162162;
        sum += (texture2D(picture, vUv + step * 3.2307692308) + texture2D(picture, vUv - step * 3.2307692308)) * 0.0702702703;
        gl_FragColor = sum;
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const add = new THREE.ShaderMaterial({
    uniforms: { picture: { value: null }, strength: { value: GLOW.strength } },
    vertexShader: VERTEX,
    fragmentShader: `
      uniform sampler2D picture;
      uniform float strength;
      varying vec2 vUv;
      void main() {
        vec3 glow = texture2D(picture, vUv).rgb * strength;
        gl_FragColor = vec4(glow, min(1.0, max(glow.r, max(glow.g, glow.b))));
        #include <colorspace_fragment>
      }`,
    // Added, colour and alpha alike: the canvas is drawn premultiplied.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const screen = new THREE.Mesh(quad, blur);
  screen.frustumCulled = false;
  const flat = new THREE.Scene().add(screen);
  const still = new THREE.OrthographicCamera();
  const size = new THREE.Vector2();
  const clear = new THREE.Color();

  const pass = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void => {
    screen.material = material;
    renderer.setRenderTarget(to);
    renderer.render(flat, still);
  };

  return {
    resize() {
      renderer.getDrawingBufferSize(size);
      const [w, h] = [Math.max(1, Math.round(size.x / GLOW.shrink)), Math.max(1, Math.round(size.y / GLOW.shrink))];
      drawn.setSize(w, h);
      across.setSize(w, h);
    },
    render(camera) {
      sources.forEach((source, i) => {
        const standIn = standIns[i]!;
        standIn.visible = true;
        for (let at: THREE.Object3D | null = source; at; at = at.parent) standIn.visible &&= at.visible;
        standIn.matrixWorld.copy(source.matrixWorld);
      });
      const kept = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear, alpha: renderer.getClearAlpha() };
      renderer.getClearColor(clear);
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = true;
      renderer.setRenderTarget(drawn);
      renderer.render(glowing, camera);
      // Two rounds of blurring across and then down, the second wider, for a soft core and a long tail.
      for (const spread of GLOW.spread) {
        blur.uniforms.picture!.value = drawn.texture;
        blur.uniforms.step!.value.set(spread / drawn.width, 0);
        pass(blur, across);
        blur.uniforms.picture!.value = across.texture;
        blur.uniforms.step!.value.set(0, spread / drawn.height);
        pass(blur, drawn);
      }
      add.uniforms.picture!.value = drawn.texture;
      renderer.autoClear = false;
      pass(add, kept.target);
      renderer.autoClear = kept.autoClear;
      renderer.setClearColor(clear, kept.alpha);
    },
  };
}

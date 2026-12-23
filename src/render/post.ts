import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { BuildingOcclusionPass } from './buildingOcclusion.ts';

export type Quality = 'high' | 'low';

const ImpactShader = {
  uniforms: {
    tDiffuse: { value: null },
    uWaves: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uAspect: { value: 1 },
    uKick: { value: 0 },
    uFlash: { value: new THREE.Vector4() },
    uDanger: { value: 0 },
    uGrade: { value: new THREE.Vector3(1, 1, 0.38) }, uShadow: { value: new THREE.Vector3() },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec4 uWaves[3]; uniform float uAspect; uniform float uKick; uniform vec4 uFlash; uniform float uDanger; uniform vec3 uGrade; uniform vec3 uShadow;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      float glint = 0.0;
      for (int i = 0; i < 3; i++) {
        vec4 w = uWaves[i];
        if (w.w <= 0.001) continue;
        vec2 d = (vUv - w.xy) * vec2(uAspect, 1.0);
        float dist = length(d);
        float ring = 1.0 - smoothstep(0.0, 0.07, abs(dist - w.z));
        uv -= (d / max(dist, 1e-4)) * ring * w.w * 0.03 / vec2(uAspect, 1.0);
        glint += ring * w.w * 0.05;
      }
      vec2 centered = vUv - 0.5;
      vec2 split = centered * (0.0006 + uKick * 0.012);
      vec3 color = vec3(texture2D(tDiffuse, uv - split).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + split).b);
      color += glint;
      float vignette = smoothstep(0.95, 0.3, length(centered * vec2(1.0, 1.1)));
      // Grade of the look (campaignLooks.ts): contrast around middle grey, saturation, a cold floor in the shadows. Neutral in free play.
      color = pow(max(color, vec3(0.0)) / 0.18, vec3(uGrade.x)) * 0.18;
      float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = max(vec3(0.0), mix(vec3(grey), color, uGrade.y)) + uShadow * (1.0 - smoothstep(0.0, 0.12, grey));
      color *= mix(1.0 - uGrade.z, 1.0, vignette);
      color += vec3(0.5, 0.0, 0.04) * uDanger * (1.0 - vignette);
      color += uFlash.rgb * uFlash.a;
      gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
      // Last pass, straight to the screen: tone mapping and output colours here save a full-screen pass of their own.
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export class PostPipeline {
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly impact: ShaderPass;
  /** Desktop only. */
  private readonly occlusion: BuildingOcclusionPass | null = null;
  private readonly waves: { position: THREE.Vector3; age: number; strength: number }[] =
    [0, 1, 2].map(() => ({ position: new THREE.Vector3(), age: 9, strength: 0 }));
  private kickAmount = 0;
  private readonly projected = new THREE.Vector3();

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, private quality: Quality) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
    if (quality === 'high') target.depthTexture = new THREE.DepthTexture(1, 1);
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality === 'high') this.composer.addPass(this.occlusion = new BuildingOcclusionPass(camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.46, 0.34, 1.05);
    this.composer.addPass(this.bloom);
    this.impact = new ShaderPass(ImpactShader);
    this.composer.addPass(this.impact);
  }

  /** The buffer the scene is drawn into: shaders compiled ahead of time must target it, not the screen. */
  get sceneTarget(): THREE.WebGLRenderTarget { return this.composer.readBuffer; }

  setSize(width: number, height: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    // Bloom is low-frequency: a third of the resolution on the low tier saves fill rate.
    const scale = this.quality === 'high' ? 0.65 : 0.35;
    this.bloom.setSize(width * dpr * scale, height * dpr * scale);
    this.impact.uniforms.uAspect.value = width / height;
  }

  get occluding(): boolean { return (this.occlusion?.strength ?? 0) > 0; }

  setOcclusion(on: boolean): void { if (this.occlusion) this.occlusion.strength = on ? 1 : 0; }

  /** The colour grade of the look on show; null is the neutral one of free play. */
  setGrade(grade: { contrast: number; saturation: number; shadow: readonly [number, number, number]; vignette: number } | null): void {
    this.impact.uniforms.uGrade.value.set(grade?.contrast ?? 1, grade?.saturation ?? 1, grade?.vignette ?? 0.38);
    this.impact.uniforms.uShadow.value.set(...(grade?.shadow ?? [0, 0, 0]));
  }

  shockwave(position: THREE.Vector3, strength: number): void {
    let slot = this.waves[0];
    for (const w of this.waves) if (w.age > slot.age) slot = w;
    slot.position.copy(position);
    slot.age = 0;
    slot.strength = strength;
    this.kickAmount = Math.max(this.kickAmount, strength * 0.6);
  }

  flash(color: THREE.Color, amount: number): void {
    (this.impact.uniforms.uFlash.value as THREE.Vector4).set(color.r, color.g, color.b, amount);
  }

  render(dt: number, camera: THREE.Camera, danger: number, motion: boolean): void {
    const uniforms = this.impact.uniforms.uWaves.value as THREE.Vector4[];
    this.waves.forEach((w, i) => {
      w.age += dt;
      const t = w.age / 0.6;
      if (t >= 1 || !motion) { uniforms[i].w = 0; return; }
      this.projected.copy(w.position).project(camera);
      uniforms[i].set(this.projected.x * 0.5 + 0.5, this.projected.y * 0.5 + 0.5, 0.02 + t * 0.42 * (0.5 + w.strength * 0.5), w.strength * (1 - t));
    });
    this.kickAmount = Math.max(0, this.kickAmount - dt * 3);
    this.impact.uniforms.uKick.value = motion ? this.kickAmount : 0;
    const flash = this.impact.uniforms.uFlash.value as THREE.Vector4;
    flash.w = Math.max(0, flash.w - dt * 1.3);
    this.impact.uniforms.uDanger.value = danger;
    this.composer.render(dt);
  }

  clear(): void {
    for (const w of this.waves) w.age = 9;
    this.kickAmount = 0;
    (this.impact.uniforms.uFlash.value as THREE.Vector4).w = 0;
  }

  dispose(): void {
    this.occlusion?.dispose();
    this.bloom.dispose();
    this.impact.dispose();
    this.composer.dispose();
  }
}

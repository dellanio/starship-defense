import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

/**
 * Desktop: ambient occlusion in the corners, under the ledges and between the parts of buildings, round stones and on the ground, worked out from the
 * depth already drawn (the scene is not drawn again). Building and scenery materials leave alpha 0 in the scene buffer, everything else 1, so
 * towers and insects are never darkened, and smoke or a tracer passing in front covers the effect too.
 */
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class BuildingOcclusionPass extends Pass {
  /** 0 switches the work off and leaves a plain copy. */
  strength = 1;
  private readonly half = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthBuffer: false });
  private readonly material: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();

  constructor(private readonly camera: THREE.PerspectiveCamera) {
    super();
    // One program for both steps: the shade worked out at half size, then blended over the picture.
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, tShade: { value: null }, uInverse: { value: new THREE.Matrix4() }, uProject: { value: new THREE.Matrix4() },
        uTexel: { value: new THREE.Vector2() }, uHalfTexel: { value: new THREE.Vector2() }, uStrength: { value: 1 }, uGather: { value: false },
      },
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor, tDepth, tShade; uniform mat4 uInverse, uProject; uniform vec2 uTexel, uHalfTexel; uniform float uStrength; uniform bool uGather; varying vec2 vUv;
        // Read at the centre of a pixel: between two, depth and position would belong to different ones and draw stripes on flat surfaces.
        vec3 at(vec2 where) { vec2 uv = (floor(where / uTexel) + 0.5) * uTexel; vec4 p = uInverse * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
        void gather() {
          // The centre of a half-size pixel is the corner of four full ones: step to the centre of one, or rounding picks a different one per row.
          vec2 here = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uTexel;
          if (texture2D(tColor, here).a > 0.95) { gl_FragColor = vec4(1.0); return; }
          vec3 p = at(here);
          // The nearer neighbour on each axis, so the normal does not smear over an edge.
          vec3 r = at(here + vec2(uTexel.x, 0.0)) - p, l = p - at(here - vec2(uTexel.x, 0.0)), t = at(here + vec2(0.0, uTexel.y)) - p, b = p - at(here - vec2(0.0, uTexel.y));
          vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
          const float RADIUS = 0.5;
          vec2 reach = RADIUS * vec2(uProject[0][0], uProject[1][1]) * 0.5 / -p.z;
          // A 4x4 pattern of turns: the blend averages exactly that block away.
          vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
          float turn = (cell.x * 4.0 + cell.y) / 16.0, hidden = 0.0;
          for (int i = 0; i < 10; i++) {
            float k = (float(i) + 0.5 + turn * 0.5) / 10.0, a = (float(i) * 0.618034 + turn) * 6.2831853;
            vec3 v = at(here + vec2(cos(a), sin(a)) * reach * k) - p;
            float d = length(v) + 1e-4;
            hidden += max(0.0, dot(v / d, n) - 0.12) * smoothstep(RADIUS * 1.6, RADIUS * 0.4, d);
          }
          gl_FragColor = vec4(clamp(1.0 - hidden / 10.0 * 2.1, 0.0, 1.0));
        }
        void blend() {
          vec4 c = texture2D(tColor, vUv);
          float mark = 1.0 - clamp(c.a, 0.0, 1.0);
          if (mark > 0.02 && uStrength > 0.0) {
            float s = 0.0;
            for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) s += texture2D(tShade, vUv + (vec2(float(x), float(y)) * 2.0 - 1.0) * uHalfTexel).r;
            c.rgb *= mix(1.0, s * 0.25, mark * uStrength);
          }
          gl_FragColor = vec4(c.rgb, 1.0);
        }
        void main() { if (uGather) gather(); else blend(); }`,
    });
  }

  override setSize(width: number, height: number): void {
    const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1);
    this.half.setSize(w, h);
    this.material.uniforms.uTexel.value.set(1 / width, 1 / height);
    this.material.uniforms.uHalfTexel.value.set(1 / w, 1 / h);
  }

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const u = this.material.uniforms;
    this.quad.material = this.material;
    u.tColor.value = read.texture;
    u.tDepth.value = read.depthTexture;
    if (this.strength > 0) {
      u.uInverse.value.copy(this.camera.projectionMatrixInverse);
      u.uProject.value.copy(this.camera.projectionMatrix);
      u.uGather.value = true;
      u.tShade.value = null; // It is being drawn into.
      renderer.setRenderTarget(this.half);
      this.quad.render(renderer);
    }
    u.uGather.value = false;
    u.tShade.value = this.half.texture;
    u.uStrength.value = this.strength;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  override dispose(): void { this.half.dispose(); this.material.dispose(); this.quad.dispose(); }
}

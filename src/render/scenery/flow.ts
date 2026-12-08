import * as THREE from 'three';

/**
 * A slow emissive flow for lava cracks and the living walls of the nest: two scrolls of value noise warp each other
 * (domain warping), a pulse breathes on top. Every fractional power is guarded and the output is clamped, so one bad
 * pixel can never spread through the HalfFloat bloom.
 */
export function flowMaterial(opts: { dark: number; hot: number; speed: number; pulse: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDark: { value: new THREE.Color(opts.dark) },
      uHot: { value: new THREE.Color(opts.hot) },
      uSpeed: { value: opts.speed },
      uPulse: { value: opts.pulse },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        #ifdef USE_INSTANCING
          world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #endif
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uDark; uniform vec3 uHot; uniform float uSpeed; uniform float uPulse;
      varying vec2 vUv; varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = vWorld.xz * 0.9;
        float t = uTime * uSpeed;
        vec2 warp = vec2(noise(p + vec2(t, 0.0)), noise(p * 1.3 - vec2(0.0, t)));
        float n = noise(p * 1.7 + warp * 2.2 + t * 0.5);
        float heat = pow(max(1e-4, n), 2.2) * (1.0 - uPulse * 0.5 + uPulse * 0.5 * sin(uTime * 1.3 + n * 6.0));
        vec3 colour = mix(uDark, uHot * 2.4, clamp(heat, 0.0, 1.0));
        gl_FragColor = vec4(min(colour, vec3(4.0)), 1.0);
      }`,
  });
}

import * as THREE from 'three';

/** One clock for every swaying plant, advanced by the field's update. */
export const windTime = { value: 0 };

/**
 * Turns a standard material into foliage: the vertices sway with height (per instance, from the `aPhase` attribute, 0 if absent),
 * and light coming from behind shows through the leaves (wrapped diffuse plus a back-light term, Barré-Brisebois GDC 2011).
 * `amplitude` in world units at height 1; `translucency` 0..1.
 */
export function windMaterial(base: THREE.MeshStandardMaterial, opts: { amplitude: number; translucency: number }): THREE.MeshStandardMaterial {
  const key = `wind-${opts.amplitude.toFixed(3)}-${opts.translucency.toFixed(3)}`;
  base.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uWindTime;
        attribute float aPhase;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        float bend = max(0.0, position.y) * ${opts.amplitude.toFixed(4)};
        float gust = sin(uWindTime * 1.3 + aPhase) * 0.7 + sin(uWindTime * 2.9 + aPhase * 1.7) * 0.3;
        transformed.x += bend * gust;
        transformed.z += bend * gust * 0.4;`);
    if (opts.translucency > 0) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          {
            vec3 toLight = directionalLights[0].direction;
            vec3 toEye = normalize(vViewPosition);
            float back = pow(max(1e-4, clamp(dot(toEye, toLight), 0.0, 1.0)), 4.0);
            float wrap = clamp((dot(-normal, toLight) + 0.5) / 1.5, 0.0, 1.0);
            reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (back + wrap * 0.35) * ${opts.translucency.toFixed(3)};
          }
        #endif`);
    }
  };
  base.customProgramCacheKey = () => key;
  base.side = THREE.DoubleSide;
  return base;
}

/** A per-instance phase attribute for `windMaterial`, from the instance positions (no randomness at run time). */
export function windPhases(geometry: THREE.BufferGeometry, mesh: THREE.InstancedMesh): void {
  const phase = new Float32Array(mesh.count);
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); phase[i] = p.x * 0.7 + p.z * 1.1; }
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
}

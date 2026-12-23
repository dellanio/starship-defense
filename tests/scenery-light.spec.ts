import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { Environment } from '../src/render/environment.ts';
import { createSeededRandom } from '../src/utils/random.ts';
import { asScenery, clump, shadeAround, smoothNormals } from '../src/render/sceneryLight.ts';

/** Rock, ground and pools share the buildings' sky and relief, without a triangle or, on phones, a texture more. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'no page needed'));

const compile = (material: THREE.MeshStandardMaterial) => {
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
};

test('each kind takes the sky and the relief on both tiers', () => {
  for (const kind of ['rock', 'ground', 'pool'] as const) for (const low of [false, true]) {
    const material = asScenery(new THREE.MeshStandardMaterial(), kind, { low }), { fragmentShader, uniforms } = compile(material), name = `${kind} ${low ? 'phone' : 'desktop'}`;
    expect(fragmentShader, name).toContain('uScene.w');
    expect(fragmentShader, name).toContain('reflectedLight.indirectDiffuse *= hollow');
    expect(fragmentShader.includes('sampler2D uRelief'), name).toBe(!low);
    expect(fragmentShader.includes('vec3 skyLight('), name).toBe(low);
    // A pool keeps its own alpha: marking it for the occlusion pass would make it opaque or vanish.
    expect(fragmentShader.includes('gl_FragColor.a = 0.0'), name).toBe(!low && kind !== 'pool');
    expect(uniforms, name).toHaveProperty('uDust');
  }
});

test('what a material already does to its shader stays', () => {
  const material = new THREE.MeshStandardMaterial();
  material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment> // own'); };
  material.customProgramCacheKey = () => 'own-key';
  expect(compile(asScenery(material, 'ground', { low: true })).fragmentShader).toContain('// own');
  expect(material.customProgramCacheKey()).toContain('own-key');
});

test('stones lose their hard corners without gaining a triangle, and shade only the ground beside them', () => {
  const before = new THREE.IcosahedronGeometry(1, 0).attributes.position.count;
  for (const g of [smoothNormals(new THREE.IcosahedronGeometry(1, 0)), clump()]) {
    expect(g.attributes.position.count).toBe(before);
    const p = g.attributes.position, n = g.attributes.normal, seen = new Map<string, string>();
    for (let i = 0; i < p.count; i++) {
      const at = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(), normal = [n.getX(i), n.getY(i), n.getZ(i)].map((v) => v.toFixed(3)).join();
      expect(seen.get(at) ?? normal).toBe(normal);
      seen.set(at, normal);
    }
  }
  const ground = new THREE.PlaneGeometry(20, 20, 40, 40).rotateX(-Math.PI / 2), count = ground.attributes.position.count;
  ground.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  shadeAround(ground, [{ x: 2, z: 2, r: 1 }, { x: 2.2, z: 2, r: 1 }], 0.5);
  for (let i = 0; i < count; i++) {
    const d = Math.hypot(ground.attributes.position.getX(i) - 2, ground.attributes.position.getZ(i) - 2), c = ground.attributes.color.getX(i);
    // Two stones close together do not add up to a black hole.
    expect(c).toBeGreaterThanOrEqual(0.5);
    if (d > 2.4) expect(c).toBe(1);
    if (d < 0.5) expect(c).toBeLessThan(0.6);
  }
});

/** Seen on 2026-12-23: the dust of the rock material covered the corner ticks a player builds by, and the siege field looked empty. */
test('the build marks of the siege field stay plain paint', () => {
  const hull = new THREE.MeshStandardMaterial(), glow = new THREE.MeshBasicMaterial();
  const field = new Environment({ hull, glow, textures: [new THREE.Texture(), new THREE.Texture()] } as never, createSeededRandom(11), true, 'siege');
  const ticks: THREE.InstancedMesh[] = [];
  field.group.traverse((o) => { if (o.name === 'build-marks') ticks.push(o as THREE.InstancedMesh); });
  expect(ticks).toHaveLength(1);
  expect(ticks[0].count).toBeGreaterThan(100);
  expect((ticks[0].material as THREE.Material).customProgramCacheKey()).not.toContain('scenery');
});

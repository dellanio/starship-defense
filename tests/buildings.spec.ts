import { expect, test, type Page } from '@playwright/test';
import * as THREE from 'three';
import { asBuilding, ContactShade, type Surface } from '../src/render/buildings.ts';

/** Buildings are lit by the sky of their phase, weathered, and grounded: in full on desktop, without one more texture on a phone. */
const compile = (surface: Surface, low: boolean) => {
  const material = asBuilding(new THREE.MeshStandardMaterial(), surface, { low });
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return { material, ...shader };
};

test('every surface takes relief, grime and shade at its foot, on both tiers', ({}, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'no page needed');
  for (const surface of ['concrete', 'metal', 'facade', 'textured'] as const) for (const low of [false, true]) {
    const { vertexShader, fragmentShader, material } = compile(surface, low), name = `${surface} ${low ? 'phone' : 'desktop'}`;
    expect(vertexShader, name).toContain('vBuild = (modelMatrix * buildAt).xyz');
    for (const part of ['vec4 rel = relief(', 'roughnessFactor = clamp(', 'reflectedLight.indirectDiffuse *= footing', 'fogColor, 0.4']) expect(fragmentShader, name).toContain(part);
    // The phone works its sky and relief out; only desktop reads a texture and marks itself for the occlusion pass.
    expect(fragmentShader.includes('sampler2D uRelief'), name).toBe(!low);
    expect(fragmentShader.includes('vec3 skyLight('), name).toBe(low);
    expect(fragmentShader.includes('gl_FragColor.a = 0.0'), name).toBe(!low);
    // Concrete and metal share a program: they differ only in numbers.
    expect(material.customProgramCacheKey(), name).toContain(surface === 'metal' ? 'concrete' : surface);
  }
});

test('contact shade holds one box per building and never runs past its pool', ({}, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'no page needed');
  const shade = new ContactShade(2);
  shade.begin();
  for (let i = 0; i < 3; i++) shade.add({ x: i, z: 0, w: 1, d: 0.5 }, i === 1);
  shade.end();
  expect(shade.mesh.count).toBe(2);
  expect(shade.mesh.visible).toBe(true);
  shade.begin(); shade.end();
  expect(shade.mesh.visible, 'nothing to draw, no draw call').toBe(false);
});

const light = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.buildingLight);

test('buildings change sky with the phase, and only desktop pays for the map and the occlusion', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5);
  expect((await light(page)).sky).toBe('aurora');
  for (const stage of ['city', 'marsh']) {
    await page.evaluate((id) => window.__THREE_GAME_TEST_HOOKS__!.startStage(id as never, false), stage);
    await page.waitForFunction((id) => window.__THREE_GAME_DIAGNOSTICS__!.buildingLight.sky === id, stage);
    const now = await light(page);
    expect(now.map, stage).toBe(!isMobile);
    if (isMobile) expect(now.occlusion, stage).toBe(false);
  }
  // A shader that does not compile logs an error.
  expect(errors).toEqual([]);
});

/** Seen on 2026-12-23: sampling between two pixels drew dark stripes over every flat roof, and no test noticed. */
test('occlusion leaves a flat surface even and darkens a corner', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop only pass');
  await page.goto('/');
  for (const [w, h] of [[200, 160], [201, 161]]) {
    const read = await page.evaluate(async ([width, height]) => {
      const id = (path: string) => import(/* @vite-ignore */ path);
      const T = await id('/@id/three') as typeof import('three');
      const { BuildingOcclusionPass } = await id('/src/render/buildingOcclusion.ts') as typeof import('../src/render/buildingOcclusion.ts');
      const renderer = new T.WebGLRenderer();
      const target = () => new T.WebGLRenderTarget(width, height, { type: T.FloatType, samples: 2, depthTexture: new T.DepthTexture(width, height) });
      const drawn = target(), out = new T.WebGLRenderTarget(width, height, { type: T.FloatType });
      const camera = new T.PerspectiveCamera(34, width / height, 0.5, 420), scene = new T.Scene();
      camera.position.set(9, 12, 9); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      // White and marked as a building: whatever is not white afterwards is shade.
      const paint = new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, 0.0); }' });
      scene.add(new T.Mesh(new T.BoxGeometry(40, 1, 40).translate(0, -0.5, 0), paint), new T.Mesh(new T.BoxGeometry(2, 2, 2).translate(-3, 1, -3), paint));
      renderer.setRenderTarget(drawn); renderer.render(scene, camera);
      const pass = new BuildingOcclusionPass(camera);
      pass.setSize(width, height); pass.render(renderer, out, drawn);
      const pixels = new Float32Array(width * height * 4);
      renderer.readRenderTargetPixels(out, 0, 0, width, height, pixels);
      const at = (x: number, y: number, z: number) => { const p = new T.Vector3(x, y, z).project(camera); return pixels[(Math.floor((p.y + 1) / 2 * height) * width + Math.floor((p.x + 1) / 2 * width)) * 4]; };
      const flat: number[] = [];
      for (let x = 0; x < 2; x += 0.05) for (let z = 0; z < 2; z += 0.05) flat.push(at(x, 0, z));
      const result = { least: Math.min(...flat), corner: at(-3, 0, -1.93), wall: at(-3, 0.08, -2) };
      pass.dispose(); drawn.dispose(); out.dispose(); renderer.dispose();
      return result;
    }, [w, h]);
    expect(read.least, `flat ground at ${w}x${h}`).toBeGreaterThan(0.98);
    expect(Math.min(read.corner, read.wall), `the foot of a wall at ${w}x${h}`).toBeLessThan(0.9);
  }
});

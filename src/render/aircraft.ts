import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Tower } from '../sim/combat.ts';
import { createGearMaterial } from './kit.ts';

/** One aircraft cut by tools/blender/aircraft.py: its body and its rotors, each rotor's geometry centred on its own hub. */
export interface AircraftModel { body: THREE.BufferGeometry; rotors: { geometry: THREE.BufferGeometry; pivot: THREE.Vector3; spin: number }[] }
export interface AircraftArt { models: Record<string, AircraftModel>; maps: { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture } }
export interface AircraftIndex { aircraft: Record<string, { rotors: { part: string; pivot: [number, number, number]; spin: number }[] }> }
export interface AircraftUrls { model: string; color: string; normal: string; orm: string }

/** Loads src/assets/aircraft/: the GLB of nodes `<kind>__body` and `<kind>__<rotor>`, the shared atlas and the hubs from index.json. */
export async function loadAircraft(urls: AircraftUrls, index: AircraftIndex): Promise<AircraftArt> {
  const loader = new THREE.TextureLoader();
  const texture = async (url: string, colour = false) => {
    const map = await loader.loadAsync(url).catch(() => { throw new Error('Bug model set failed to load: aircraft texture'); });
    map.flipY = false;
    map.anisotropy = 4;
    if (colour) map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  const [gltf, color, normal, orm] = await Promise.all([
    new GLTFLoader().loadAsync(urls.model).catch(() => { throw new Error('Bug model set failed to load: aircraft'); }),
    texture(urls.color, true), texture(urls.normal), texture(urls.orm),
  ]);
  gltf.scene.updateMatrixWorld(true);
  const parts = new Map<string, THREE.BufferGeometry>();
  gltf.scene.traverse((o) => { if (o instanceof THREE.Mesh) parts.set(o.name, o.geometry.clone().applyMatrix4(o.matrixWorld)); });
  const models: Record<string, AircraftModel> = {};
  for (const [kind, entry] of Object.entries(index.aircraft)) {
    const body = parts.get(`${kind}__body`);
    if (!body) throw new Error(`Bug model set is incomplete: missing aircraft ${kind}`);
    models[kind] = {
      body,
      rotors: entry.rotors.map((r) => {
        const pivot = new THREE.Vector3(...r.pivot);
        const geometry = parts.get(`${kind}__${r.part}`)!.translate(-pivot.x, -pivot.y, -pivot.z);
        return { geometry, pivot, spin: r.spin };
      }),
    };
  }
  return { models, maps: { color, normal, orm } };
}

/** An aircraft from its model: the body, and each rotor in a group at its hub (the group turns, the blades go round the hub). */
function fromModel(model: AircraftModel, material: THREE.Material): { craft: THREE.Group; rotors: THREE.Object3D[] } {
  const craft = new THREE.Group();
  craft.add(new THREE.Mesh(model.body, material));
  const rotors = model.rotors.map((r, i) => {
    const hub = new THREE.Group();
    hub.name = `rotor${i}`;
    hub.position.copy(r.pivot);
    hub.userData.spin = r.spin;
    hub.add(new THREE.Mesh(r.geometry, material));
    craft.add(hub);
    return hub;
  });
  return { craft, rotors };
}

/**
 * The towers' aircraft (the Drone's fighter-bomber): a small procedural airframe per plane in the air, olive painted metal with a dark canopy and a soft
 * shadow on the ground beneath it, so its height reads from the top-down camera. It banks into its turns. A stand-in until the Kit 2 model pass.
 * The sim owns where it is (`Tower.craft`); this only draws it, and a plane whose strip is gone is hidden the same frame.
 */
const OLIVE = 0x6f7a46;
const DARK = 0x2c3120;

function airframe(): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: OLIVE, metalness: 0.45, roughness: 0.55 });
  const trim = new THREE.MeshStandardMaterial({ color: DARK, metalness: 0.3, roughness: 0.4 });
  const plane = new THREE.Group();
  const part = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    plane.add(mesh);
    return mesh;
  };
  part(0.13, 0.11, 0.72, 0, 0, 0, paint); // fuselage
  part(0.09, 0.06, 0.16, 0, 0.07, 0.12, trim); // canopy
  part(0.92, 0.025, 0.2, 0, -0.01, 0.02, paint); // wings
  part(0.34, 0.02, 0.11, 0, 0.01, -0.31, paint); // tailplane
  part(0.02, 0.13, 0.12, 0, 0.08, -0.3, paint); // fin
  part(0.05, 0.05, 0.12, -0.24, -0.05, 0.06, trim); // bomb rack under each wing
  part(0.05, 0.05, 0.12, 0.24, -0.05, 0.06, trim);
  plane.scale.setScalar(0.85);
  return plane;
}

/**
 * The Gunship: a heavier airframe with a cabin, stub wings carrying a missile pod each, a chin cannon, a tail boom with its fin, and a main rotor
 * (two crossed blades, named 'rotor', spun by `Airframes.update`). Olive like the plane, a stand-in until the Kit 3 model pass.
 */
function gunshipFrame(): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: OLIVE, metalness: 0.45, roughness: 0.55 });
  const trim = new THREE.MeshStandardMaterial({ color: DARK, metalness: 0.3, roughness: 0.4 });
  const craft = new THREE.Group();
  const part = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent: THREE.Object3D = craft) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  part(0.26, 0.22, 0.5, 0, 0, 0.05, paint); // cabin
  part(0.2, 0.1, 0.16, 0, 0.04, 0.3, trim); // canopy
  part(0.08, 0.08, 0.62, 0, 0.04, -0.5, paint); // tail boom
  part(0.02, 0.2, 0.12, 0, 0.12, -0.78, paint); // fin
  part(0.62, 0.03, 0.12, 0, -0.05, 0.02, paint); // stub wings
  part(0.07, 0.07, 0.2, -0.3, -0.09, 0.04, trim); // missile pods
  part(0.07, 0.07, 0.2, 0.3, -0.09, 0.04, trim);
  part(0.04, 0.04, 0.2, 0, -0.14, 0.32, trim); // chin cannon
  part(0.05, 0.08, 0.05, 0, 0.15, 0.05, trim); // mast
  const rotor = new THREE.Group();
  rotor.name = 'rotor';
  rotor.position.set(0, 0.2, 0.05);
  part(1.2, 0.012, 0.06, 0, 0, 0, trim, rotor);
  part(0.06, 0.012, 1.2, 0, 0, 0, trim, rotor);
  craft.add(rotor);
  return craft;
}

interface Slot { kind: string; plane: THREE.Group; shadow: THREE.Mesh; yaw: number; bank: number; rotors: THREE.Object3D[]; meshy: boolean; phase: number }

/** Rotor turns per second, in radians: fast enough to blur at the game's distance, slow enough not to strobe at 60 fps. */
const ROTOR_SPEED = 26;

export class Airframes {
  readonly group = new THREE.Group();
  private readonly material: THREE.MeshStandardMaterial | null;
  private time = 0;

  /** `colourOnly`: the low tier's material, the colour atlas alone (as the catalog turrets there). Without art the box stand-ins fly. */
  constructor(private readonly art: AircraftArt | null = null, colourOnly = false) {
    this.material = art ? createGearMaterial(art.maps, colourOnly) : null;
  }

  private readonly slots = new Map<number, Slot>();
  private readonly shadowGeometry = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2);
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });

  /** What flies now, for the diagnostics. */
  /** Each aircraft for the diagnostics; `screen` is where it is drawn, in 0..1 from the top left (for close-up captures). */
  describe(camera: THREE.Camera): { kind: string; model: 'meshy' | 'procedural'; rotors: number[]; screen: [number, number] }[] {
    return [...this.slots.values()].map((s) => {
      const p = s.plane.position.clone().project(camera);
      return { kind: s.kind, model: s.meshy ? 'meshy' as const : 'procedural' as const, rotors: s.rotors.map((r) => r.rotation.y), screen: [(p.x + 1) / 2, (1 - p.y) / 2] as [number, number] };
    });
  }

  update(towers: readonly Tower[], dt: number): void {
    this.time += dt;
    const seen = new Set<number>();
    for (const t of towers) {
      const c = t.craft;
      if (!c) continue;
      seen.add(t.id);
      let slot = this.slots.get(t.id);
      if (!slot) {
        const model = this.art?.models[t.kind];
        let plane: THREE.Group, rotors: THREE.Object3D[];
        if (model && this.material) ({ craft: plane, rotors } = fromModel(model, this.material));
        else { plane = t.kind === 'gunship' ? gunshipFrame() : airframe(); rotors = plane.children.filter((o) => o.name === 'rotor'); }
        plane.name = 'aircraft';
        const shadow = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
        shadow.scale.set(1, 1, 1.5);
        shadow.renderOrder = 2;
        this.group.add(plane, shadow);
        slot = { kind: t.kind, plane, shadow, yaw: c.yaw, bank: 0, rotors, meshy: !!model && !!this.material, phase: t.id * 1.7 };
        this.slots.set(t.id, slot);
      }
      // Bank into the turn: the roll follows how fast the heading swings, eased so a straight leg levels out.
      const turn = Math.atan2(Math.sin(c.yaw - slot.yaw), Math.cos(c.yaw - slot.yaw));
      const want = Math.max(-0.7, Math.min(0.7, (turn / Math.max(dt, 1e-3)) * 0.35));
      slot.bank += (want - slot.bank) * Math.min(1, dt * 6);
      slot.yaw = c.yaw;
      slot.plane.visible = slot.shadow.visible = true;
      // A gunship bobs as it hovers, leans into its flight instead of banking like a plane, and its rotors turn (the pair against each other).
      if (slot.rotors.length) {
        for (const r of slot.rotors) r.rotation.y += dt * ROTOR_SPEED * ((r.userData.spin as number | undefined) ?? 1);
        slot.plane.position.set(c.x, c.y + Math.sin(this.time * 2.3 + slot.phase) * 0.03, c.z);
        slot.plane.rotation.set(Math.min(0.25, Math.abs(slot.bank)), c.yaw, -slot.bank * 0.4, 'YXZ');
      } else {
        slot.plane.position.set(c.x, c.y, c.z);
        slot.plane.rotation.set(0, c.yaw, -slot.bank, 'YXZ');
      }
      slot.shadow.position.set(c.x, 0.03, c.z);
      slot.shadow.rotation.y = c.yaw;
    }
    for (const [id, slot] of this.slots) {
      if (seen.has(id)) continue;
      this.group.remove(slot.plane, slot.shadow);
      // The box stand-ins own their geometry; a model's is shared by every aircraft of its kind.
      if (!slot.meshy) slot.plane.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      this.slots.delete(id);
    }
  }
}

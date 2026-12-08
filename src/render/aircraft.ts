import * as THREE from 'three';
import type { Tower } from '../sim/combat.ts';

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

interface Slot { plane: THREE.Group; shadow: THREE.Mesh; yaw: number; bank: number; rotor: THREE.Object3D | null }

export class Airframes {
  readonly group = new THREE.Group();
  private readonly slots = new Map<number, Slot>();
  private readonly shadowGeometry = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2);
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });

  update(towers: readonly Tower[], dt: number): void {
    const seen = new Set<number>();
    for (const t of towers) {
      const c = t.craft;
      if (!c) continue;
      seen.add(t.id);
      let slot = this.slots.get(t.id);
      if (!slot) {
        const plane = t.kind === 'gunship' ? gunshipFrame() : airframe();
        plane.name = 'aircraft';
        const shadow = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
        shadow.scale.set(1, 1, 1.5);
        shadow.renderOrder = 2;
        this.group.add(plane, shadow);
        slot = { plane, shadow, yaw: c.yaw, bank: 0, rotor: plane.getObjectByName('rotor') ?? null };
        this.slots.set(t.id, slot);
      }
      // Bank into the turn: the roll follows how fast the heading swings, eased so a straight leg levels out.
      const turn = Math.atan2(Math.sin(c.yaw - slot.yaw), Math.cos(c.yaw - slot.yaw));
      const want = Math.max(-0.7, Math.min(0.7, (turn / Math.max(dt, 1e-3)) * 0.35));
      slot.bank += (want - slot.bank) * Math.min(1, dt * 6);
      slot.yaw = c.yaw;
      slot.plane.visible = slot.shadow.visible = true;
      slot.plane.position.set(c.x, c.y, c.z);
      // A gunship leans into its flight instead of banking like a plane, and its rotor turns.
      if (slot.rotor) { slot.rotor.rotation.y += dt * 22; slot.plane.rotation.set(Math.min(0.25, Math.abs(slot.bank)) , c.yaw, -slot.bank * 0.4, 'YXZ'); }
      else slot.plane.rotation.set(0, c.yaw, -slot.bank, 'YXZ');
      slot.shadow.position.set(c.x, 0.03, c.z);
      slot.shadow.rotation.y = c.yaw;
    }
    for (const [id, slot] of this.slots) {
      if (seen.has(id)) continue;
      this.group.remove(slot.plane, slot.shadow);
      slot.plane.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      this.slots.delete(id);
    }
  }
}

import * as THREE from 'three';

/** Billboarded health bars in a single draw call; used by structures and soldiers. */
export class HealthBars {
  readonly mesh: THREE.InstancedMesh;
  private readonly left: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private count = 0;

  constructor(private readonly capacity: number, width: number, height: number) {
    const geometry = new THREE.PlaneGeometry(1, 1);
    this.left = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    this.left.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aLeft', this.left);
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uSize: { value: new THREE.Vector2(width, height) } },
      vertexShader: /* glsl */ `
        uniform vec2 uSize; attribute float aLeft; varying float vLeft; varying vec2 vUv;
        void main() {
          vLeft = aLeft; vUv = uv;
          vec4 centre = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
          centre.xy += position.xy * uSize;
          gl_Position = projectionMatrix * centre;
        }`,
      fragmentShader: /* glsl */ `
        varying float vLeft; varying vec2 vUv;
        void main() {
          vec3 color = vec3(0.012, 0.016, 0.006);
          if (vUv.x > 0.03 && vUv.x < 0.97 && vUv.y > 0.18 && vUv.y < 0.82 && (vUv.x - 0.03) / 0.94 < vLeft) {
            color = mix(vec3(1.0, 0.16, 0.05), vec3(0.95, 0.7, 0.15), smoothstep(0.25, 0.75, vLeft));
          }
          gl_FragColor = vec4(color, 0.9);
        }`,
    }), capacity);
    this.mesh.renderOrder = 10;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin(): void { this.count = 0; }

  add(x: number, y: number, z: number, left: number): void {
    if (this.count >= this.capacity) return;
    this.mesh.setMatrixAt(this.count, this.m.makeTranslation(x, y, z));
    this.left.setX(this.count++, left);
  }

  end(shown: boolean): void {
    this.mesh.count = this.count;
    this.mesh.visible = shown && this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.left.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

import { Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { bindShoe } from './heel-contact.mjs';

const clamp = value => Math.max(0, Math.min(1, value));

export class SoleShadow {
  constructor(contact) {
    this.contact = contact;
    this.geometry = new PlaneGeometry(.242, .223);
    this.point = new Vector3();
    this.center = new Vector3();
    this.direction = new Vector3();
    this.feet = ['Left', 'Right'].map((side, i) => {
      const shoe = bindShoe(contact.model.getObjectByName(side + 'Foot'), contact.shoes[i]);
      const sections = [shoe.heel, shoe.front].map(points => {
        const material = new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { opacity: { value: 0 } },
          vertexShader: `
            varying vec2 soleUv;
            void main() {
              soleUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
          fragmentShader: `
            uniform float opacity;
            varying vec2 soleUv;
            void main() {
              float radius = length(soleUv * 2.0 - 1.0);
              gl_FragColor = vec4(0.21, 0.18, 0.14, opacity * (1.0 - smoothstep(0.26, 1.0, radius)));
            }`,
        });
        const mesh = new Mesh(this.geometry, material);
        mesh.rotation.order = 'YXZ';
        mesh.rotation.x = -Math.PI / 2;
        mesh.visible = false;
        contact.model.parent.add(mesh);
        return { points, mesh };
      });
      return { shoe, sections };
    });
  }

  update(enabled) {
    const groundY = this.contact.model.matrixWorld.elements[13];
    for (const { shoe, sections } of this.feet) {
      const matrix = shoe.foot.matrixWorld;
      const forward = this.direction.copy(shoe.axis).transformDirection(matrix);
      for (const { points, mesh } of sections) {
        this.center.set(0, 0, 0);
        let lowest = Infinity;
        for (const point of points) {
          this.point.copy(point).applyMatrix4(matrix);
          lowest = Math.min(lowest, this.point.y);
          this.center.add(this.point);
        }
        const alpha = enabled ? .43 * clamp(1 - (lowest - groundY - .0015) / .009) : 0;
        mesh.visible = alpha > 0;
        if (!mesh.visible) continue;
        this.center.multiplyScalar(1 / points.length);
        mesh.position.set(this.center.x, groundY + .0012, this.center.z);
        mesh.rotation.y = Math.atan2(forward.x, forward.z);
        mesh.material.uniforms.opacity.value = alpha;
      }
    }
  }

  dispose() {
    for (const { sections } of this.feet) {
      for (const { mesh } of sections) {
        mesh.removeFromParent();
        mesh.material.dispose();
      }
    }
    this.geometry.dispose();
  }
}

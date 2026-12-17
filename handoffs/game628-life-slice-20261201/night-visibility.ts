import { Vector3, type Camera, type Material, type Object3D } from 'three';
import type { IWorld } from '../../src/engine/core/types.js';
import type { State } from '../../src/engine/protocol/components.js';

type NearbyModel = { model: Object3D; materials: Material[] };

export class NightVisibility {
  private readonly eye = new Vector3();
  private readonly target = new Vector3();
  private readonly center = new Vector3();
  private readonly ray = new Vector3();
  private readonly towardResident = new Vector3();
  private readonly faded = new Map<Material, { opacity: number; alphaHash: boolean }>();

  update(world: IWorld, camera: Camera, getModel: (id: string) => NearbyModel | undefined) {
    const next = new Set<Material>();
    const names: string[] = [];
    const player = getModel('player')?.model;
    if (player?.visible && world.getComponent<State>('weather-preset', 'State')?.current === 'env.night') {
      camera.getWorldPosition(this.eye);
      for (const [id] of world.query('CrowdAvoidance')) {
        if (id === 'player') continue;
        const resident = getModel(id);
        if (!resident?.model.visible || !this.blocksPlayer(player, resident.model)) continue;
        names.push(id);
        for (const material of resident.materials) next.add(material);
      }
    }
    for (const [material, original] of this.faded) {
      if (next.has(material)) continue;
      material.opacity = original.opacity;
      if (material.alphaHash !== original.alphaHash) {
        material.alphaHash = original.alphaHash;
        material.needsUpdate = true;
      }
      this.faded.delete(material);
    }
    for (const material of next) {
      if (this.faded.has(material)) continue;
      this.faded.set(material, { opacity: material.opacity, alphaHash: material.alphaHash });
      material.opacity *= .22;
      if (!material.alphaHash) {
        material.alphaHash = true;
        material.needsUpdate = true;
      }
    }
    return names;
  }

  private blocksPlayer(player: Object3D, resident: Object3D) {
    this.center.copy(resident.position);
    this.center.y += .82;
    for (const height of [.70, 1.10, 1.48]) {
      this.target.copy(player.position);
      this.target.y += height;
      this.ray.subVectors(this.target, this.eye);
      const distance = this.ray.length();
      this.ray.normalize();
      this.towardResident.subVectors(this.center, this.eye);
      const depth = this.towardResident.dot(this.ray);
      if (depth <= 0 || depth >= distance - .12) continue;
      this.towardResident.addScaledVector(this.ray, -depth);
      if (Math.hypot(this.towardResident.x / .43, this.towardResident.y / .83, this.towardResident.z / .43) < 1) return true;
    }
    return false;
  }
}

import type { IWorld } from '@engine/core/types.js';
import type { Flag, Resource, State } from '@engine/protocol/components.js';
import { Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import catalog from './appearance-catalog.json';
import { fitHeadAccessory, fitHeadFeature } from './head-fit.js';

type Field = keyof typeof catalog.fields;
type Look = Record<Field, number>;
type HairShape = {
  shift?: [number, number, number]; scale?: [number, number, number]; roll?: number; hidden?: boolean;
  pose?: [number, number, number, number, number, number];
};
const fields = Object.keys(catalog.fields) as Field[];
const facialParts = ['eyes', 'brows', 'nose', 'mouth'] as const;
type FaceRecipe = {
  mesh: string; width: number; height: number; depth?: number; roll?: number;
  wink?: number; detail?: string;
};
const featurePattern = /^look-feature-(eyes|brows|nose|mouth|detail)-(.+)-(left|right|center)$/;
const featurePositions = {
  eyes: [10.5, 6.25, 25.9], brows: [11.4, 14.1, 26.9], nose: [0, -.35, 25.0], mouth: [0, -8.4, 26.0],
} as const;
const storageKey = 'game628.appearance.v1';

function readLook(world: IWorld, saved: boolean): Look {
  return Object.fromEntries(fields.map(field => [
    field, Number(world.getComponent<State>(`${saved ? 'saved' : 'draft'}-${field}`, 'State')?.current ?? 0),
  ])) as Look;
}

export function restoreAppliedAppearance(entities: Record<string, { State?: State; Visibility?: { visible: boolean }; Resource?: Resource }>) {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!stored || typeof stored !== 'object') return;
    for (const field of fields) {
      const index = stored.look?.[field] ?? (field === 'headShape' ? 0 : undefined);
      if (!Number.isInteger(index) || index < 0 || index >= catalog.fields[field].options.length) return;
    }
    const body = stored.body;
    if (typeof body !== 'string' || !/^[0-2][0-2][01][01]$/.test(body) || !entities[`avatar-${body}`]?.Visibility) return;
    for (const [key, value] of Object.entries(stored.look)) {
      if (!fields.includes(key as Field)) continue;
      for (const prefix of ['draft', 'saved']) {
        const component = entities[`${prefix}-${key}`]?.State;
        if (component) component.current = component.previous = String(value);
      }
    }
    for (const [index, field] of ['expression', 'build', 'hat', 'hand'].entries()) {
      const state = entities[`state-${field}`]?.State;
      if (state) state.current = state.previous = body[index]!;
    }
    for (const key of ['hair', 'glasses', ...facialParts]) {
      const page = entities[`${key}-page`]?.Resource;
      if (page) page.current = Math.floor(stored.look[key] / 6);
    }
    const applied = entities['applied-look']?.State;
    if (applied) applied.current = applied.previous = body;
    for (const [id, entity] of Object.entries(entities)) {
      if (/^avatar-[0-9]{4}$/.test(id) && entity.Visibility) entity.Visibility.visible = id === `avatar-${body}`;
    }
  } catch {
    // Editing remains available if preview storage is unavailable or contains invalid JSON.
  }
}

export class AppearancePresentation {
  private modelLooks = new WeakMap<Object3D, string>();
  private lastSaved?: string;
  private selected?: Look;
  private signature = '';
  private browPreview = false;

  setLook(look: Look) {
    this.selected = look;
    this.browPreview = false;
    this.signature = JSON.stringify([look, false]);
  }

  update(world: IWorld, canPersist: boolean) {
    const applied = world.getComponent<Flag>('view', 'Flag')?.active === true;
    this.selected = readLook(world, applied);
    this.browPreview = world.getComponent<State>('look-tab', 'State')?.current === 'face'
      && world.getComponent<State>('face-picker', 'State')?.current === 'brows'
      && !world.getComponent<Flag>('cape-panel', 'Flag')?.active;
    this.signature = JSON.stringify([this.selected, this.browPreview]);
    if (!applied || !canPersist) return;
    const body = world.getComponent<State>('applied-look', 'State')?.current;
    const saved = JSON.stringify({ body, look: this.selected });
    if (saved === this.lastSaved) return;
    this.lastSaved = saved;
    try { localStorage.setItem(storageKey, saved); } catch { /* Session preview is still usable. */ }
  }

  private fitFeature(mesh: Mesh, part: keyof typeof featurePositions | 'detail', shape: string, side: string, look: Look) {
    const family = part === 'detail' ? 'mouth' : part;
    const recipe: FaceRecipe | null | undefined = catalog.faceRecipes[family][look[family]];
    if (!recipe) { mesh.visible = false; return; }
    const mirror = side === 'right' ? -1 : 1;
    const chosen = part === 'detail' ? recipe.detail
      : recipe.wink === mirror ? 'line' : recipe.mesh;
    mesh.visible = chosen === shape;
    if (!mesh.visible) return;
    const [x, y, z] = featurePositions[family];
    if (part === 'detail') {
      mesh.position.set(0, y + recipe.height * (shape === 'teeth' ? .16 : -.38), z + .9);
      mesh.scale.set(recipe.width * .59, recipe.height * .46, .32);
      return;
    }
    const height = recipe.wink === mirror ? recipe.height * .56 : recipe.height;
    const eyeHeight = catalog.faceRecipes.eyes[look.eyes]?.height ?? 4;
    const lift = part === 'brows' ? Math.max(0, eyeHeight - 4) * .55 : 0;
    mesh.position.set(x * mirror, y + lift, z);
    mesh.scale.set(recipe.width * mirror, height, recipe.depth ?? .9);
    mesh.rotation.z = (recipe.roll ?? 0) * Math.PI / 180 * mirror;
  }

  readonly paint = (id: string, model: Object3D) => {
    const look = this.selected;
    if (!look || !/^avatar-[0-9]{4}$/.test(id) || this.modelLooks.get(model) === this.signature) return;
    this.modelLooks.set(model, this.signature);
    const hairColor = catalog.fields.hairColor.colors[look.hairColor]!;
    const skin = catalog.fields.skin.colors[look.skin]!;
    const iris = catalog.fields.iris.colors[look.iris]!;
    const outfit = catalog.fields.outfit.colors[look.outfit]!;
    const browColor = this.browPreview ? new Color(hairColor).lerp(new Color('#352219'), .58) : hairColor;
    const shape = catalog.hairShapes[look.hair] as Record<string, HairShape>;
    model.traverse(node => {
      if (!(node instanceof Mesh)) return;
      const part = facialParts.find(part => node.name.startsWith(`face-${part}-`));
      const feature = featurePattern.exec(node.name);
      if (feature) this.fitFeature(node, feature[1] as keyof typeof featurePositions | 'detail', feature[2]!, feature[3]!, look);
      if (part) node.visible = node.name === `face-${part}-${look[part]}`;
      const glasses = node.name.startsWith('look-glasses-');
      if (glasses) node.visible = node.name === catalog.accessoryNodes.glasses[look.glasses];
      if (node.name.startsWith('look-moustache')) node.visible = node.name === catalog.accessoryNodes.moustache[look.moustache];
      if (node.name.startsWith('look-beard')) node.visible = node.name === catalog.accessoryNodes.beard[look.beard];
      if (/^cap-(crown|visor)$/.test(node.name)) node.visible = !this.browPreview;
      if (node.visible) {
        if (feature) fitHeadFeature(node, look.headShape, feature[1]!);
        else if (/^ear-/.test(node.name)) fitHeadAccessory(node, look.headShape, false);
        else if (part || glasses || /^look-(moustache|beard)/.test(node.name)) fitHeadAccessory(node, look.headShape, true);
      }
      if (part === 'brows' || feature?.[1] === 'brows') {
        node.castShadow = false;
        node.receiveShadow = false;
      }
      const extraHair = node.name.startsWith('hair-extra-');
      const hair = extraHair || /^(hair-crown|back-hair|side-hair-|fringe-)/.test(node.name);
      const skinMesh = /^(head$|ear-|.*-(forearm|hand|arm-upper)$)/.test(node.name);
      const pieces = shape[node.name];
      if (hair) {
        const obscuresBrows = node.name.startsWith('fringe-') || !!(pieces?.pose && pieces.pose[2] > 19 && pieces.pose[1] > 9);
        node.visible = (extraHair ? !!pieces?.pose : pieces?.hidden !== true) && !(this.browPreview && obscuresBrows);
      }
      if (hair || node.name === 'head') {
        node.userData.lookRest ??= { position: node.position.clone(), scale: node.scale.clone(), roll: node.rotation.z };
        const rest = node.userData.lookRest;
        node.position.copy(rest.position);
        node.scale.copy(rest.scale);
        node.rotation.z = rest.roll;
        if (pieces?.pose) {
          const [x, y, z, sx, sy, sz] = pieces.pose;
          node.position.set(x, y, z);
          node.scale.set(sx, sy, sz);
        }
        if (pieces?.shift) node.position.set(node.position.x + pieces.shift[0], node.position.y + pieces.shift[1], node.position.z + pieces.shift[2]);
        if (pieces?.scale) node.scale.set(node.scale.x * pieces.scale[0], node.scale.y * pieces.scale[1], node.scale.z * pieces.scale[2]);
        node.rotation.z += pieces?.roll ?? 0;
        if (node.name === 'hair-crown' && this.browPreview) node.position.y += 4;
        if (node.name === 'head') {
          if (look.starter === 1) node.scale.x *= .975;
          const weights = node.morphTargetInfluences;
          if (weights) {
            weights.fill(0);
            if (look.headShape > 0) weights[look.headShape - 1] = 1;
          }
        }
      }
      const family = part ?? feature?.[1];
      const color = glasses ? catalog.glassesColors[look.glasses]
        : family === 'brows' ? browColor
        : hair || /^look-(beard|moustache)/.test(node.name) ? hairColor
        : family === 'eyes' ? iris
        : family === 'nose' ? new Color(skin).multiplyScalar(.87)
        : feature && family === 'mouth' && feature[2] === 'lip' ? '#784740'
        : skinMesh ? skin
        : /^(shirt-body|apron-front|.*-sleeve)$/.test(node.name) ? outfit : undefined;
      if (color) {
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
          if (material instanceof MeshStandardMaterial) material.color.set(color);
        }
      }
    });
  };
}

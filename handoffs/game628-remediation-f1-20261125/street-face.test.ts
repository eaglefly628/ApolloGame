import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { faceParts, readConfirmedFace } from './face-handoff.js';
import { selectStreetFace } from './street-face.js';

const art = new URL('./site/art/', import.meta.url);
function file(path: string): ArrayBuffer {
  const data = readFileSync(new URL(path, art));
  return new Uint8Array(data).buffer;
}
function unpack(bytes: ArrayBuffer) {
  const header = new DataView(bytes);
  expect(header.getUint32(8, true)).toBe(bytes.byteLength);
  const length = header.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)));
  const bin = new Uint8Array(bytes, 28 + length);
  return { json, bin };
}

describe('Title to street appearance', () => {
  it('accepts the versioned four choices and rejects ambiguous or unsupported values', () => {
    expect(readConfirmedFace(new URLSearchParams('scene=crowd-street'))).toBeUndefined();
    expect(readConfirmedFace(new URLSearchParams('face=v1.0010'))).toBe('0010');
    for (const value of ['v2.0010', 'v1.0219', 'v1.001', '0010', 'v1.0010&face=v1.2222', '']) {
      expect(() => readConfirmedFace(new URLSearchParams(`face=${value}`))).toThrow();
    }
  });

  it('reuses the exact Title geometry on the original street animations for every combination', () => {
    const original = unpack(file('street-performers/traveler-martial-preview.glb'));
    const bank = file('street-performers/traveler-martial-title-faces.glb');
    const title = JSON.parse(new TextDecoder().decode(file('face-studio-20261120/face-0000.gltf')));
    const titleBin = file('face-studio-20261120/shared-body.bin');
    function positions(gltf: any, node: any, bin: ArrayBufferLike, offset = 0) {
      const primitive = gltf.meshes[node.mesh].primitives[0];
      const accessor = gltf.accessors[primitive.attributes.POSITION];
      const view = gltf.bufferViews[accessor.bufferView];
      return new Uint8Array(bin, offset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0), accessor.count * 12);
    }
    for (let value = 0; value < 81; value++) {
      const id = value.toString(3).padStart(4, '0');
      const { json, bin } = unpack(selectStreetFace(bank, id));
      expect(json.animations).toEqual(original.json.animations);
      expect(Buffer.compare(bin.subarray(0, original.bin.length), original.bin)).toBe(0);
      const head = json.nodes.find((node: any) => node.name === 'Head');
      const children = head.children.map((index: number) => json.nodes[index]);
      const originalFeatures = ['eye--1', 'eye-1', 'brow--1', 'brow-1', 'nose', 'smile'];
      expect(children.some((node: any) => originalFeatures.includes(node.name))).toBe(false);
      expect(children.filter((node: any) => node.name.startsWith('face-'))).toHaveLength(4);
      for (const [slot, part] of faceParts.entries()) {
        const name = `face-${part}-${id[slot]}`;
        const actual = children.find((node: any) => node.name === name);
        const source = title.nodes.find((node: any) => node.name === name);
        expect(actual).toBeDefined();
        expect(Buffer.compare(positions(json, actual, bin.buffer, bin.byteOffset), positions(title, source, titleBin))).toBe(0);
      }
    }
  });
});

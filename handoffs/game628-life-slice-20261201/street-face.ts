import { faceParts } from './face-handoff.js';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON = 0x4e4f534a;

type FaceBank = {
  defaults: number[];
  variants: Record<(typeof faceParts)[number], number[]>;
};

type HeadNode = { children: number[]; extras?: { game628TitleFace: FaceBank } };

// Select Head children in the GLB recipe before the normal renderer loads it.
export function selectStreetFace(asset: ArrayBuffer, id: string): ArrayBuffer {
  const header = new DataView(asset);
  if (header.getUint32(0, true) !== GLB_MAGIC || header.getUint32(4, true) !== 2 ||
      header.getUint32(16, true) !== GLB_JSON) {
    throw new Error('Expected a Game 628 GLB face bank');
  }

  const binOffset = 20 + header.getUint32(12, true);
  const recipe = JSON.parse(new TextDecoder().decode(new Uint8Array(asset, 20, binOffset - 20)));
  const head = (recipe.nodes as HeadNode[]).find(node => node.extras?.game628TitleFace);
  if (!head?.extras) throw new Error('Missing Game 628 Head face bank');

  const { defaults, variants } = head.extras.game628TitleFace;
  const selected = faceParts.map((part, index) => variants[part][Number(id[index])]);
  if (selected.some(index => !Number.isInteger(index) || !recipe.nodes[index])) {
    throw new Error('Missing confirmed Game 628 face geometry');
  }
  head.children = [...head.children.filter(index => !defaults.includes(index)), ...selected];

  const json = new TextEncoder().encode(JSON.stringify(recipe));
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const binary = new Uint8Array(asset, binOffset);
  const result = new ArrayBuffer(20 + jsonLength + binary.length);
  const bytes = new Uint8Array(result);
  bytes.set(new Uint8Array(asset, 0, 20));
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(json, 20);
  bytes.set(binary, 20 + jsonLength);
  const resultHeader = new DataView(result);
  resultHeader.setUint32(8, result.byteLength, true);
  resultHeader.setUint32(12, jsonLength, true);
  return result;
}

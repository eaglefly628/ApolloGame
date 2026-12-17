import { readFileSync, writeFileSync } from 'node:fs';
import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

import { join } from 'node:path';

const [streetGlb,textures,output]=process.argv.slice(2);
if (!streetGlb || !textures || !output) throw Error('Usage: node bake-snow.mjs <street.glb> <texture-folder> <output.glb>');
const bytes=readFileSync(streetGlb);
const length = bytes.readUInt32LE(12);
const source = JSON.parse(bytes.subarray(20, length + 20));
for (const mesh of source.meshes) for (const primitive of mesh.primitives) delete primitive.material;
delete source.materials;
delete source.images;
delete source.textures;
const json = Buffer.from(JSON.stringify(source));
const padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
const tail = bytes.subarray(20 + length);
const header = Buffer.from(bytes.subarray(0, 20));
header.writeUInt32LE(20 + padded.length + tail.length, 8);
header.writeUInt32LE(padded.length, 12);
const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(Buffer.concat([header, padded, tail])).buffer, '');
gltf.scene.updateMatrixWorld(true);

const ray = new Raycaster(), down = new Vector3(0, -1, 0);
const storefronts = [
  ['grocery__canvas__clothGreen', -8.25, 4, .84],
  ['bakery__canvas__clothGold', -4.35, 3.8, .87],
  ['noodles__wood', .9, 3.5, .92],
  ['catcafe__canvas__clothGreen', 4.55, 3.8, .78],
  ['repair__canvas__clothBlue', 8.35, 3.8, .81],
];
const positions = [], colors = [], uvs = [], indices = [];
const snowWhite = new Color(0xf9fcff), snowShade = new Color(0xa9becf);
const tint = new Color();

function drift({center,width,rows,columns,sample}) {
  const start = positions.length / 3;
  for (let col = 0; col <= columns; col++) {
    const u = col / columns;
    const x = center + width * (u - .5);
    for (let row = 0; row <= rows; row++) {
      const {y,z,light} = sample(x, u, row / rows);
      positions.push(x,y,z);
      uvs.push(x * 1.45, z * 1.45 + y * .31);
      tint.copy(snowShade).lerp(snowWhite,light);
      colors.push(tint.r,tint.g,tint.b);
      if (col && row) {
        const i = start + col * (rows + 1) + row;
        indices.push(i - rows - 2, i - rows - 1, i, i - rows - 2, i, i - 1);
      }
    }
  }
}

for (const [name, center, width, front] of storefronts) {
  const mesh = gltf.scene.getObjectByName(name);
  if (!mesh) throw Error('Missing awning: ' + name);
  drift({center,width:width-.64,rows:11,columns:42,sample(x,u,t) {
    const taper = Math.sin(Math.PI * u) ** .32;
    const lobe = .5 + .28 * Math.sin(x * 8.3) + .15 * Math.sin(x * 17.1 + 1.7);
    const scour = Math.max(0, Math.sin(x * 3.1 + center) - .32) ** 2;
    const hem = front - .065 + .08 * lobe - .17 * scour - .16 * (1 - taper);
    const lip = Math.max(0, (t - .80) / .20);
    const seam = .08 + .045 * Math.cos(x * 4.2 + center);
    const z = seam + (hem - seam) * Math.min(t / .80, 1);
    ray.set(new Vector3(x, 2.95, z), down);
    const hit = ray.intersectObject(mesh,true)[0]?.point;
    if (!hit || hit.y < 2.40) throw Error('Snow missed shelf: ' + name + ' at ' + x + ', ' + z);
    const depth = (.012 + taper * (.031 + .096 * lobe)) * (.75 + .25 * Math.sin(t * 10 - x * 2.1));
    const contact = Math.exp(-t * 7) * .24;
    return {
      y:hit.y + depth * Math.cos(lip * Math.PI / 2) - lip * .012,
      z:z + depth * .58 * Math.sin(lip * Math.PI / 2),
      light:.94 - .46 * lip - contact + .06 * Math.sin(x * 19 + t * 27),
    };
  }});
  drift({center,width:width-.57,rows:8,columns:40,sample(x,u,t) {
    const taper = Math.sin(Math.PI * u) ** .40;
    const lobe = .56 + .24 * Math.sin(x * 7.2+1) + .12 * Math.cos(x * 13.8);
    const depth = .015 + taper * (.05 + .102 * lobe);
    const curve = t * Math.PI;
    return {
      y:3.042 + depth * Math.max(0, Math.sin(curve)) - .025 * Math.max(0,(t-.78)/.22) * taper,
      z:.207 + (.077 + .035 * taper * lobe) * t + .012 * Math.sin(curve),
      light:.91 - .34 * Math.max(0,(t-.62)/.38) + .04 * Math.cos(x * 16 + t),
    };
  }});
}
const cap = new BufferGeometry();
cap.setAttribute('position', new Float32BufferAttribute(positions, 3));
cap.setAttribute('color', new Float32BufferAttribute(colors, 3));
cap.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
cap.setIndex(indices);
cap.computeVertexNormals();
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    void blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); });
  }
};
const banks = [
  [-9.31,3.31,1.95,.55], [-7.15,3.42,1.36,.40], [-5.88,3.36,1.61,.60],
  [-4.22,3.40,1.53,.52], [-2.05,3.44,1.46,.40], [.16,3.35,1.96,.63],
  [2.82,3.42,1.57,.44], [4.57,3.37,1.75,.53], [6.68,3.42,1.62,.51], [8.68,3.40,1.84,.60],
  [-7.25,1.12,1.20,.45], [-5.95,1.34,.96,.48], [-3.31,1.33,1.25,.49],
  [-.61,1.33,.94,.53], [2.60,1.31,.89,.42], [6.30,1.38,1.04,.57], [9.30,1.26,.88,.40],
];
const snow = new Group();
snow.add(new Mesh(cap, new MeshStandardMaterial({name:'Snow crust',vertexColors:true,roughness:.94})));
for (const variant of [0,1]) {
  const xyz = [], uv = [], faces = [];
  for (const [i,[x,z,width,height]] of banks.entries()) {
    if (i % 2 !== variant) continue;
    const v = xyz.length / 3;
    const left = x-width/2, right = x+width/2, back = z-height/2, front = z+height/2;
    xyz.push(left,.019,back, left,.019,front, right,.019,front, right,.019,back);
    uv.push(0,1, 0,0, 1,0, 1,1);
    faces.push(v,v+1,v+2, v,v+2,v+3);
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute('position',new Float32BufferAttribute(xyz,3));
  mesh.setAttribute('uv',new Float32BufferAttribute(uv,2));
  mesh.setIndex(faces);
  snow.add(new Mesh(mesh,new MeshBasicMaterial({name:'Snow bank '+variant,transparent:true,alphaTest:.03})));
}

// The exporter handles geometry and PBR material data. Attach the authored
// PNGs directly as glTF buffer views so the offline bake needs no DOM canvas.
const bake = Buffer.from(await new GLTFExporter().parseAsync(snow,{binary:true}));
const layoutLength = bake.readUInt32LE(12);
const model = JSON.parse(bake.subarray(20,20+layoutLength));
const parts = [bake.subarray(28+layoutLength)];
let offset = parts[0].length;
model.images = [];
model.textures = [];
model.samplers = [{wrapS:10497,wrapT:10497},{wrapS:33071,wrapT:33071}];
for (const [name,path,sampler] of [
  ['Snow crust','crust.png',0], ['Snow bank 0','pavement-0.png',1], ['Snow bank 1','pavement-1.png',1],
]) {
  const png = readFileSync(join(textures,path));
  const view = model.bufferViews.push({buffer:0,byteOffset:offset,byteLength:png.length})-1;
  parts.push(png,Buffer.alloc((4-png.length%4)%4));
  offset += parts.at(-1).length + png.length;
  const source = model.images.push({bufferView:view,mimeType:'image/png'})-1;
  const index = model.textures.push({sampler,source})-1;
  const material = model.materials.find(m=>m.name===name);
  material.pbrMetallicRoughness.baseColorTexture = {index};
}
model.buffers[0].byteLength = offset;
const payload = Buffer.concat(parts);
const manifest = Buffer.from(JSON.stringify(model));
const aligned = Buffer.concat([manifest,Buffer.alloc((4-manifest.length%4)%4,32)]);
const glbHeader = Buffer.from(bake.subarray(0,20));
glbHeader.writeUInt32LE(28+aligned.length+payload.length,8);
glbHeader.writeUInt32LE(aligned.length,12);
const binaryHeader = Buffer.from(bake.subarray(20+layoutLength,28+layoutLength));
binaryHeader.writeUInt32LE(payload.length,0);
writeFileSync(output,Buffer.concat([glbHeader,aligned,binaryHeader,payload]));

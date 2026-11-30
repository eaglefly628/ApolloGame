import assert from 'node:assert/strict';
import { addAppearanceMeshes } from './bake-appearance-meshes.mjs';
import fs from'node:fs/promises';import path from'node:path';import{fileURLToPath}from'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'..'),c=JSON.parse(await fs.readFile(path.join(here,'face-contract.json'),'utf8')),scenes=path.join(root,'public/scenes');
const familyLabels = { eyes: '眼睛', brows: '眉毛', nose: '鼻子', mouth: '嘴巴' };
const uiConditions = {};
const button = (id, label, action, kind = 'ghost', layout = { minHeight: 36 }) => ({
  id, type: 'Button', props: { label, action, kind },
  layout,
});
const label = (id, text, size = 14) => ({ id, type: 'Label', props: { text, size, color: 'text' } });
const group = (id, layout, children) => ({ id, type: 'Panel', props: { bare: true }, layout, children });

function featureRow(family, names, {
  namespace = 'face', conditions = uiConditions, title = familyLabels[family], minHeight = 36, firstIndex = 0, rowId = family, selectionEdge = 'gold',
} = {}) {
  const options = names.map((name, offset) => {
    const index = firstIndex + offset;
    const fsmId = `${namespace}.${family}`;
    const action = `${fsmId}.${index}`;
    const id = `${family}-${index}`;
    conditions[action] = { kind: 'state', fsmId, equals: String(index) };
    const target = { minHeight };
    return group(id, { flex: 1, minWidth: 0 }, [
      {
        id: `${id}-selection-frame`, type: 'Panel', props: { edge: selectionEdge },
        layout: { padding: 0, radius: 8 }, visibleWhen: action,
        children: [button(`${id}-selected`, `✓ ${name}`, action, 'quiet', {
          ...target, fx: [{ kind: 'ripple' }],
        })],
      },
      {
        id: `${id}-option-frame`, type: 'Panel', props: {},
        layout: { padding: 0, radius: 8 }, visibleWhen: `!${action}`,
        children: [button(`${id}-available`, name, action, 'quiet', target)],
      },
    ]);
  });
  return group(`row-${rowId}`, { direction: 'row', align: 'center', gap: 8 }, [
    ...(title ? [{ ...label(`label-${rowId}`, title), layout: { width: 42 } }] : []),
    ...options,
  ]);
}

function layout(gallery = false) {
  const title = gallery ? '五位店员' : '居民捏脸';
  const tab = gallery ? button('studio', '返回捏脸', 'host.faceStudio') : button('gallery', '五位店员', 'host.faceGallery');
  const footer = gallery
    ? [label('instructions', '看看五位店员各自的眼神和笑容。')]
    : [group('face-controls', { maxWidth: 560, gap: 8 }, [
      ...Object.entries(c.families).map(([family, names]) => featureRow(family, names)),
      group('actions', { direction: 'row', justify: 'center', gap: 8 }, [
        button('random', '随机一张', 'face.random', 'ghost', { minHeight: 40, fx: [{ kind: 'ripple' }] }),
        button('reset', '恢复初始脸', 'host.faceReset', 'ghost', { minHeight: 40 }),
        button('wave', '打个招呼', 'face.wave', 'ghost', { minHeight: 40 }),
      ]),
    ])];
  return {
    id: 'prototype', type: 'Screen', props: { fill: true },
    children: [
      {
        id: 'header', type: 'Panel', props: {},
        layout: { direction: 'row', align: 'center', padding: 12, gap: 12 },
        children: [
          { ...label('title', title, 21), layout: { flex: 1 } },
          ...(!gallery ? [button('avatar-studio', '全身编辑', 'host.avatarStudio')] : []),
          tab,
        ],
      },
      { id: 'scene-stage', type: 'Panel', props: { bare: true }, layout: { flex: 1 } },
      { id: 'footer', type: 'Panel', props: {}, layout: { align: 'center', padding: 12 }, children: footer },
    ],
  };
}
const common={sky:{Sky3D:{top:0x91bdd9,bottom:0xe0e6d9,env:.04,clouds:false}},sun:{Light3D:{kind:'directional',color:0xffe3bc,intensity:2,dirX:.5,dirY:-1,dirZ:-.8,castShadow:true}},ambient:{Light3D:{kind:'ambient',color:0xb9d0db,intensity:1.1}},floor:{Transform3D:{x:0,y:-.08,z:0},Mesh3D:{shape:'box',width:14,height:.16,depth:7,frontTint:0xc3bea9},Material3D:{color:0xc3bea9,roughness:.95}},camera:{Camera3D:{yaw:0,pitch:.025,distance:7,projection:'ortho',orthoSize:.48,near:.1,far:5000,pivotX:0,pivotY:1.32,pivotZ:.05}}};
const e=structuredClone(common),keys={KeyR:{action:'face.random'},Space:{action:'face.wave'}},assets=c.variants.map(v=>({kind:'model',key:v.key,src:v.src}));
for(const family of Object.keys(c.families))e['state-'+family]={State:{fsmId:'face.'+family,current:'0',previous:'0'}};
e.seed={RandomSeed:{seed:c.seed,sequence:0}};
const characters=[];
for(const v of c.variants){const id='face-'+v.id;e[id]={Transform:{x:0,y:0,rotation:0,scaleX:1,scaleY:1},Velocity:{vx:0,vy:0,angular:0},Model3D:{modelKey:v.key,scale:1},AnimState3D:{clip:'idle',loop:true,speed:1},Tag:{flags:1},Visibility:{visible:v.id==='0000'}};characters.push({entity:id,idle:'idle',walk:'walk',nominalSpeedPerTick:.9221460884538626/60,gesture:{action:'face.wave',clip:'wave',durationMs:4733.333333}});
 const signal='show.'+v.id;e['choose-'+v.id]={EventWhen:{signal,mode:'edge',armed:false,when:{kind:'and',of:Object.entries(v.dna).map(([family,index])=>({kind:'state',fsmId:'face.'+family,equals:String(index)}))}}};e['hide-'+v.id]={Effect:{onSignal:signal,kind:'set-visible-tagged',tagMask:1,value:false,order:0}};e['show-'+v.id]={Effect:{onSignal:signal,kind:'set-visible',targetEntity:id,value:true,order:1}};}
function effect(id,onSignal,family,value,order=0,chance){e[id]={Effect:{onSignal,kind:'set-state',targetId:'face.'+family,value:String(value),order,...(chance?{chance}:{})}};}
for(const family of Object.keys(c.families))for(let index=0;index<3;index++){const action='face.'+family+'.'+index;e['input-'+family+'-'+index]={KeyBinding:{key:action,signal:action}};effect('select-'+family+'-'+index,action,family,index);}
e['input-random']={KeyBinding:{key:'face.random',signal:'face.random'}};
for(const[fi,family]of Object.keys(c.families).entries()){effect('random-'+family+'-0','face.random',family,0,fi*3);effect('random-'+family+'-1','face.random',family,1,fi*3+1,{num:1,den:2});effect('random-'+family+'-2','face.random',family,2,fi*3+2,{num:1,den:3});}
const links={'host.faceStudio':'face-studio','host.faceGallery':'face-gallery','host.faceReset':'face-studio','host.avatarStudio':'avatar-studio'},studio={assets,links,prefetchLinks:['host.faceGallery'],keys,characters,manifest:{capabilities:['j1-state','w1-random','t2-keybind','t2-event-when','t2-effect-apply'],entities:e},layout:layout(false),uiConditions,framing:{minHalfWidth:.37,minHalfHeight:.48},faceSystem:{version:1,seed:c.seed,finiteCombinations:81,stateIds:Object.keys(c.families).map(k=>'face.'+k),randomRule:'default0; P(set1)=1/2; P(override2)=1/3 => uniform three-way; 8 engine PRNG draws/click'}};
await fs.writeFile(path.join(scenes,'face-studio.json'),JSON.stringify(studio,null,2));
const ge=structuredClone(common);ge.camera.Camera3D={yaw:.04,pitch:.04,distance:10,projection:'ortho',orthoSize:1.20,near:.1,far:5000,pivotX:0,pivotY:.95,pivotZ:.05};
for(let i=0;i<c.npcs.length;i++){const n=c.npcs[i],x=(i-2)*1.6;ge['npc-'+n.shop]={Transform3D:{x,y:0,z:0},Model3D:{modelKey:n.modelKey,scale:1},AnimState3D:n.AnimState3D};ge['label-'+n.shop]={Transform3D:{x,y:0,z:.3},WorldUI3D:{offsetY:0,text:{grocery:'果蔬铺',bakery:'面包房',noodles:'面馆',catcafe:'猫咖',bikeshop:'修车铺'}[n.shop],size:13,color:'#2c3d40'}};}
const gallery={assets:c.npcs.map(n=>({kind:'model',key:n.modelKey,src:n.src})),links:{'host.faceStudio':'face-studio'},keys:{},framing:{minHalfWidth:4.1,minHalfHeight:1.2},manifest:{capabilities:[],entities:ge},layout:layout(true)};await fs.writeFile(path.join(scenes,'face-gallery.json'),JSON.stringify(gallery,null,2));console.log('[face-scenes:commit]',{studioVariants:c.variants.length,galleryNPCs:c.npcs.length,seed:c.seed});

// Local silhouette study using explicit torso, apron and seat nodes from the same authored resident.
const bodyPresets = [
  { id: 'slim', label: '纤瘦', width: 0.78, depth: 0.74 },
  { id: 'regular', label: '匀称', width: 1, depth: 1 },
  { id: 'full', label: '圆润', width: 1.28, depth: 1.43 },
];
const bodyEntities = structuredClone(common);
bodyEntities.camera.Camera3D = {
  yaw: 0, pitch: 0.05, distance: 7, projection: 'ortho',
  orthoSize: 1.05, near: 0.1, far: 5000, pivotX: 0, pivotY: 0.84, pivotZ: 0,
};
const original = c.variants.find(variant => variant.id === '0000');
const baseFace = JSON.parse(await fs.readFile(path.join(root, 'public', original.src), 'utf8'));
function applyBodyPreset(model, preset) {
  for (const name of ['shirt-body', 'apron-front', 'apron-pocket', 'trouser-seat']) {
    const node = model.nodes.find(node => node.name === name);
    node.scale[0] *= preset.width;
    node.scale[2] *= preset.depth;
    node.translation[2] *= preset.depth;
  }
  const shoulderOffset = Math.max(-0.8, (preset.width - 1) * 22);
  for (const [shoulder, side] of [['LeftShoulder', 1], ['RightShoulder', -1]]) {
    model.nodes.find(node => node.name === shoulder).translation[0] += side * shoulderOffset;
  }
}

async function writeAvatarModel(key, model) {
  const src = original.src.replace('face-0000.gltf', `${key}.gltf`);
  await fs.writeFile(path.join(root, 'public', src), JSON.stringify(model));
  return { kind: 'model', key, src };
}

const bodyAssets = [];
for (const [index, preset] of bodyPresets.entries()) {
  const key = `body-${preset.id}`;
  const model = structuredClone(baseFace);
  applyBodyPreset(model, preset);
  bodyAssets.push(await writeAvatarModel(key, model));

  const x = (index - 1) * 1.05;
  bodyEntities[key] = {
    Transform3D: { x, y: 0, z: 0, rotY: 0.36 },
    Model3D: { modelKey: key, scale: 1 },
    AnimState3D: { clip: 'idle', loop: true, speed: 1 },
  };
  bodyEntities[`label-${preset.id}`] = {
    Transform3D: { x, y: -0.11, z: 0.42 },
    WorldUI3D: { offsetY: 0, text: preset.label, size: 14, color: '#233239' },
  };
}

const bodyLayout = layout(true);
bodyLayout.children[0].children[0].props.text = '居民体型';
bodyLayout.children[0].children[1] = button('avatar-studio', '全身编辑', 'host.avatarStudio', 'ghost', { minHeight: 44 });
bodyLayout.children[2].children[0].props.text = '同身高下比较躯干的宽度和厚度';
const bodyStudy = {
  assets: bodyAssets, links: { 'host.avatarStudio': 'avatar-studio' }, prefetchLinks: [], keys: {},
  framing: { minHalfWidth: 1.68, minHalfHeight: 1.05 },
  manifest: { capabilities: [], entities: bodyEntities },
  layout: bodyLayout, bodyPresets,
};
await fs.writeFile(path.join(scenes, 'body-study.json'), JSON.stringify(bodyStudy, null, 2));

// A small, separately authored library of compatible whole-body recipes.
const capeContract = JSON.parse(await fs.readFile(path.join(root, 'cape-contract.json'), 'utf8'));
const capeProfiles = JSON.parse(await fs.readFile(path.join(root, 'inputs/cloth-profiles.json'), 'utf8'));
const avatarFields = {
  expression: { title: '脸部', initial: 0, options: [
    { label: '微笑', face: '0000' }, { label: '笑眼', face: '1100' }, { label: '俏皮', face: '2022' },
  ] },
  build: { title: '体型', initial: 1, options: bodyPresets },
  hat: { title: '帽子', initial: 0, options: [
    { label: '短檐帽', id: 'cap' }, { label: '不戴帽', id: 'none' },
  ] },
  hand: { title: '手形', initial: 0, options: [
    { label: '圆手', id: 'round', scale: [1, 1, 1] },
    { label: '宽掌', id: 'broad', scale: [1.28, 1.06, 1.23] },
  ] },
};
const fieldEntries = Object.entries(avatarFields);
const avatarConditions = {};
const appearance = JSON.parse(await fs.readFile(path.join(root, 'appearance-catalog.json'), 'utf8'));
const draftState = key => `looks.${key}`;
const savedState = key => `looks.saved.${key}`;
const panels = appearance.panels.map(({id, label: title}) => [id, title]);
const editorTabs = group('appearance-tabs', { direction: 'row', justify: 'center', gap: 4 }, panels.flatMap(([id, title]) => [
  { ...button(`tab-${id}-selected`, `✓ ${title}`, `looks.tab.${id}`, 'quiet', { minHeight: 44, flex: 1, minWidth: 0 }), visibleWhen: `looks.tab.${id}` },
  { ...button(`tab-${id}`, title, `looks.tab.${id}`, 'quiet', { minHeight: 44, flex: 1, minWidth: 0 }), visibleWhen: `!looks.tab.${id}` },
]));
const lookRow = (key, names, rowId = key, firstIndex = 0, title = '') =>
  featureRow(key, names, { namespace: 'looks', title, conditions: avatarConditions, minHeight: 44, rowId, firstIndex, selectionEdge: 'ok' });
const facialKinds = Object.keys(appearance.facePages);
const accessoryGroups = [
  { id: 'glasses', label: '眼镜', fields: ['glasses'] },
  { id: 'facialHair', label: '胡子', fields: ['moustache','beard'] },
  { id: 'hat', label: '帽子', fields: ['hat'] },
];
const pagedParts = { hair: appearance.hairPages, glasses: appearance.glassesPages, ...appearance.facePages };
const appearanceRows = new Map(Object.entries(appearance.fields)
  .filter(([key]) => !(key in pagedParts) && key !== 'headShape')
  .map(([key, field]) => [key, lookRow(key, field.options, key, 0, field.title)]));

const pageSize = 6;
function makePicker(key, pageTitles) {
  const pageId = `looks.${key}.page`;
  const options = appearance.fields[key].options;
  assert.equal(Math.ceil(options.length / pageSize), pageTitles.length);
  const pages = pageTitles.map((title, index) => {
    const visibleWhen = `${pageId}.${index}`;
    avatarConditions[visibleWhen] = { kind: 'resource', id: pageId, cmp: 'eq', value: index };
    const start = index * pageSize;
    return {
      panel: { ...group(`${key}-page-${index}`, {gap: 4}, [
        lookRow(key, options.slice(start, start + 3), `${key}-${index}-top`, start),
        ...(options.length > start + 3
          ? [lookRow(key, options.slice(start + 3, start + 6), `${key}-${index}-bottom`, start + 3)] : []),
      ]), visibleWhen },
      label: { ...label(`${key}-page-label-${index}`, `${title} · ${index + 1}/${pageTitles.length}`, 13),
        layout: { flex: 1 }, visibleWhen },
    };
  });
  const pagerButton = (direction, title, limit) => {
    const id = `${key}-${direction}`;
    const signal = `looks.${key}.${direction}`;
    const limitFlag = `${pageId}.${limit}`;
    return [
      { ...button(id, title, signal, 'ghost', { minHeight: 44 }), visibleWhen: `!${limitFlag}` },
      { id: `${id}-limit`, type: 'Button', props: { label: title, kind: 'ghost', disabled: true },
        layout: { minHeight: 44 }, visibleWhen: limitFlag },
    ];
  };
  return group(`${key}-catalog`, { gap: 4 }, [
    group(`${key}-pagination`, { direction: 'row', align: 'center', gap: 8 }, [
      ...pagerButton('prev', '上一页', 0),
      ...pages.map(page => page.label),
      ...pagerButton('next', '下一页', pageTitles.length - 1),
    ]),
    ...pages.map(page => page.panel),
  ]);
}
for (const [key, titles] of Object.entries(pagedParts)) appearanceRows.set(key, makePicker(key, titles));
function pickerTabs(namespace, entries) {
  return group(`${namespace}-picker-tabs`, { direction: 'row', gap: 5 }, entries.flatMap(({id, label: title}) => {
    const signal = `looks.${namespace}.${id}`;
    return [
      { ...button(`${namespace}-picker-${id}-selected`, `✓ ${title}`, signal, 'ghost', { minHeight: 44, flex: 1, minWidth: 0 }), visibleWhen: signal },
      { ...button(`${namespace}-picker-${id}`, title, signal, 'ghost', { minHeight: 44, flex: 1, minWidth: 0 }), visibleWhen: `!${signal}` },
    ];
  }));
}
const facePickerTabs = pickerTabs('face', facialKinds.map(key => ({id:key, label: appearance.fields[key].title})));
const accessoryPickerTabs = pickerTabs('extras', accessoryGroups);
const heads = appearance.fields.headShape.options;
appearanceRows.set('headShape', group('head-catalog', { gap: 4 }, [
  lookRow('headShape', heads.slice(0, 4), 'head-shapes-top', 0),
  lookRow('headShape', heads.slice(4), 'head-shapes-bottom', 4),
]));
const bodyRows = new Map(fieldEntries.map(([key, field]) => [key,
  featureRow(key, field.options.map(option => option.label), { namespace: 'avatar', title: field.title, conditions: avatarConditions, minHeight: 44, selectionEdge: 'ok' }),
]));
const avatarLayout = layout(true);
avatarLayout.children[0].children = [
  group('avatar-title', { flex: 1, gap: 2 }, [
    label('title', '角色编辑', 21),
    { ...label('draft-status', '草稿预览', 12), visibleWhen: 'avatar.status.draft' },
    { ...label('applied-status', '已应用', 12), visibleWhen: 'avatar.status.applied' },
    { ...label('avatar-loading', '正在准备角色', 12), visibleWhen: 'avatar.model.loading' },
    { ...label('avatar-load-failed', '角色加载失败', 12), visibleWhen: 'avatar.model.failed' },
  ]),
  button('studio', '捏脸', 'looks.tab.face', 'ghost', { minHeight: 44 }),
  button('hands-lab', '交互', 'host.handsLab', 'ghost', { minHeight: 44 }),
  { ...button('open-cape', '试披风', 'cape.panel.open', 'ghost', { minHeight: 44 }), visibleWhen: '!cape.panel' },
  { ...button('close-cape', '回外观', 'cape.panel.close', 'ghost', { minHeight: 44 }), visibleWhen: 'cape.panel' },
];
avatarLayout.children[2].children = [
  { ...group('avatar-controls', { maxWidth: 560, gap: 6 }, [
    appearanceRows.get('starter'),
    editorTabs,
    ...appearance.panels.map(({id, fields}) => ({
      ...group(`appearance-${id}`, { gap: 4 }, id === 'face' ? [
        facePickerTabs,
        ...facialKinds.map(key => ({ ...appearanceRows.get(key), visibleWhen: `looks.face.${key}` })),
        { ...label('brow-clear-preview', '编辑眉毛时暂收帽檐和刘海', 12), visibleWhen: 'looks.face.brows' },
      ] : id === 'extras' ? [
        accessoryPickerTabs,
        ...accessoryGroups.map(({id: groupId, fields: keys}) => ({
          ...group(`extras-${groupId}-fields`, {gap: 4}, keys.map(key => appearanceRows.get(key) ?? bodyRows.get(key))),
          visibleWhen: `looks.extras.${groupId}`,
        })),
      ] : fields.map(key => appearanceRows.get(key) ?? bodyRows.get(key))),
      visibleWhen: `looks.tab.${id}`,
    })),
    group('avatar-actions', { direction: 'row', justify: 'center', gap: 8 }, [
      button('avatar-wave', '挥手', 'avatar.wave', 'ghost', { minHeight: 44 }),
      button('avatar-reset', '重置', 'avatar.reset', 'ghost', { minHeight: 44 }),
      { ...button('avatar-view-applied', '看已应用', 'avatar.view.applied', 'ghost', { minHeight: 44 }), visibleWhen: '!avatar.view.applied' },
      { ...button('avatar-view-draft', '回到预览', 'avatar.view.draft', 'ghost', { minHeight: 44 }), visibleWhen: 'avatar.view.applied' },
      { ...button('avatar-apply', '应用', 'avatar.apply', 'primary', { minHeight: 44, fx: [{ kind: 'ripple' }] }), visibleWhen: '!avatar.view.applied' },
    ]),
  ]), visibleWhen: '!cape.panel' },
  { ...group('cape-controls', { maxWidth: 560, gap: 8 }, [
    ...Object.entries({
      unfitted: '当前体型的披风版型待拟合', undressed: '披风未穿戴', preparing: '正在准备动态披风', unavailable: '当前设备无法启动动态披风',
      dressed: '动态披风试穿中', off: '披风已停用', 'degraded-low': '性能预算超限，已切低档', 'degraded-off': '性能预算超限，已停用',
    }).map(([status, text]) => ({ ...label(`cape-${status}`, text, 14), visibleWhen: `cape.status.${status}` })),
    group('cape-tier-buttons', { direction: 'row', gap: 8, justify: 'center' }, [
      ...[['normal', '标准'], ['low', '低档'], ['off', '停用']].flatMap(([tier, title]) => [
        { ...button(`cape-tier-${tier}-active`, `✓ ${title}`, `cape.tier.${tier}`, 'ghost', { minHeight: 44 }), visibleWhen: `cape.tier.${tier}` },
        { ...button(`cape-tier-${tier}`, title, `cape.tier.${tier}`, 'ghost', { minHeight: 44 }), visibleWhen: `!cape.tier.${tier}` },
      ]),
    ]),
    group('cape-actions', { direction: 'row', gap: 8, justify: 'center' }, [
      { ...button('cape-enter', '试穿披风', 'avatar.cape.on', 'ghost', { minHeight: 44, fx: [{ kind: 'ripple' }] }), visibleWhen: '!cape.requested' },
      { ...button('cape-remove', '脱下披风', 'avatar.cape.off', 'ghost', { minHeight: 44, fx: [{ kind: 'ripple' }] }), visibleWhen: 'cape.requested' },
      button('cape-wave', '挥手', 'avatar.wave', 'ghost', { minHeight: 44 }),
    ]),
    label('cape-motion-help', '方向键行走，松开停步，换方向转身。', 13),
  ]), visibleWhen: 'cape.panel' },
];

const avatarEntities = structuredClone(common);
avatarEntities.camera.Camera3D = {
  ...avatarEntities.camera.Camera3D, orthoSize: 1.01, pivotY: 0.84, pivotZ: 0,
};
const defaults = fieldEntries.map(([, spec]) => spec.initial).join('');
const flag = (id, equals = true) => ({ kind: 'flag', id, equals });
const state = (fsmId, equals) => ({ kind: 'state', fsmId, equals });
const setFlag = (onSignal, targetId, value) => ({ Effect: { onSignal, kind: 'set-flag', targetId, value } });
const input = signal => ({ KeyBinding: { key: signal, signal } });
const appliedView = 'avatar.view.applied';
const applyPending = 'avatar.apply.pending';
const appliedLook = capeContract.avatar.appliedLookStateId;
const motionRoot = capeContract.avatar.motionRoot;
avatarEntities[motionRoot] = {
  Transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
  Velocity: { vx: 0, vy: 0, angular: 0 },
  Controllable: { playerId: 'p1', speed: .9221460884538626 / 60 },
  FaceRotate: { source: 'velocity' }, FaceDir: { x: 0, y: 1 },
  Bounds: { minX: -.79, maxX: .79, minY: -.35, maxY: .35 },
};
avatarEntities['cape-preview-cloth'] = { Transform3D: { x: 0, y: 0, z: 0 } };
for (const id of new Set(Object.values(capeProfiles.body).flatMap(profile => profile.proxyBindings.map(proxy => proxy.id)))) {
  avatarEntities[`cape-preview-proxy-${id}`] = { Transform3D: { x: 0, y: 0, z: 0 } };
}
avatarConditions['cape.panel'] = flag('cape.panel');
avatarConditions['cape.requested'] = flag(capeContract.request.enabledFlagId);
avatarEntities['cape-panel'] = { Flag: { id: 'cape.panel', active: false } };
avatarEntities['cape-tier'] = { State: {
  fsmId: capeContract.request.tierStateId, current: capeContract.request.defaultTier, previous: capeContract.request.defaultTier,
} };
for (const [signal, value] of [['cape.panel.open', true], ['cape.panel.close', false]]) {
  avatarEntities[`input-${signal}`] = input(signal);
  avatarEntities[`set-${signal}`] = setFlag(signal, 'cape.panel', value);
}
avatarEntities['cape-tier-revision'] = { Resource: { id: 'cape.tier.revision', current: 0, min: 0, max: 1000000000 } };
for (const tier of capeContract.request.tiers) {
  const signal = `cape.tier.${tier}`;
  avatarConditions[signal] = state(capeContract.request.tierStateId, tier);
  avatarEntities[`input-${signal}`] = input(signal);
  avatarEntities[`set-${signal}`] = { Effect: {
    onSignal: signal, kind: 'set-state', targetId: capeContract.request.tierStateId, value: tier,
  } };
  avatarEntities[`revision-${signal}`] = { Effect: {
    onSignal: signal, kind: 'modify-resource', targetId: 'cape.tier.revision', op: 'add', value: 1,
  } };
}
avatarConditions[appliedView] = flag(appliedView);
avatarEntities['view'] = { Flag: { id: appliedView, active: false } };
avatarEntities['apply-pending'] = { Flag: { id: applyPending, active: false } };
avatarEntities['applied-look'] = { State: { fsmId: appliedLook, current: defaults, previous: defaults } };
avatarEntities['cape-request'] = { Flag: { id: capeContract.request.enabledFlagId, active: false } };
for (const signal of ['avatar.apply', 'avatar.view.applied', 'avatar.view.draft', 'avatar.cape.on', 'avatar.cape.off']) {
  avatarEntities[`input-${signal}`] = input(signal);
}
avatarEntities['request-apply'] = setFlag('avatar.apply', applyPending, true);
avatarEntities['view-applied'] = setFlag('avatar.view.applied', appliedView, true);
avatarEntities['view-draft'] = setFlag('avatar.view.draft', appliedView, false);
avatarEntities['reset-view'] = setFlag('avatar.reset', appliedView, false);
avatarEntities['cape-on'] = setFlag('avatar.cape.on', capeContract.request.enabledFlagId, true);
avatarEntities['cape-off'] = setFlag('avatar.cape.off', capeContract.request.enabledFlagId, false);
for (const [field, spec] of fieldEntries) {
  const fsmId = `avatar.${field}`;
  const initial = String(spec.initial);
  avatarEntities[`state-${field}`] = { State: { fsmId, current: initial, previous: initial } };
  for (const index of spec.options.keys()) {
    const signal = `${fsmId}.${index}`;
    avatarEntities[`input-${field}-${index}`] = { KeyBinding: { key: signal, signal } };
    avatarEntities[`select-${field}-${index}`] = {
      Effect: { onSignal: signal, kind: 'set-state', targetId: fsmId, value: String(index) },
    };
    avatarEntities[`preview-${field}-${index}`] = setFlag(signal, appliedView, false);
  }
  avatarEntities[`reset-${field}`] = {
    Effect: { onSignal: 'avatar.reset', kind: 'set-state', targetId: fsmId, value: initial },
  };
}
avatarEntities['input-reset'] = { KeyBinding: { key: 'avatar.reset', signal: 'avatar.reset' } };
const lookPending = 'looks.pending';
avatarEntities['look-pending'] = { Flag: { id: lookPending, active: false } };
avatarEntities['look-apply'] = setFlag('avatar.apply', lookPending, true);
avatarEntities['look-tab'] = { State: { fsmId: 'looks.tab', current: 'face', previous: 'face' } };
const changeState = (onSignal, targetId, value) => ({ Effect: { onSignal, kind: 'set-state', targetId, value: String(value) } });
for (const [namespace, ids] of [['face', facialKinds], ['extras', accessoryGroups.map(({id}) => id)]]) {
  const fsmId = `looks.${namespace}`;
  avatarEntities[`${namespace}-picker`] = { State: { fsmId, current: ids[0], previous: ids[0] } };
  for (const id of ids) {
    const signal = `${fsmId}.${id}`;
    avatarConditions[signal] = state(fsmId, id);
    avatarEntities[`input-${signal}`] = input(signal);
    avatarEntities[`select-${signal}`] = changeState(signal, fsmId, id);
  }
}
for (const [key, titles] of Object.entries(pagedParts)) {
  const id = `looks.${key}.page`;
  avatarEntities[`${key}-page`] = { Resource: { id, current: 0, min: 0, max: titles.length - 1 } };
  for (const [signal, op, value] of [[`looks.${key}.prev`, 'add', -1], [`looks.${key}.next`, 'add', 1], ['avatar.reset', 'set', 0]]) {
    avatarEntities[`input-${signal}`] = input(signal);
    avatarEntities[`${key}-page-${signal}`] = { Effect: {
      onSignal: signal, kind: 'modify-resource', targetId: id, op, value,
    } };
  }
}
for (const [id] of panels) {
  const signal = `looks.tab.${id}`;
  avatarConditions[signal] = state('looks.tab', id);
  avatarEntities[`input-${signal}`] = input(signal);
  avatarEntities[`select-${signal}`] = changeState(signal, 'looks.tab', id);
  avatarEntities[`close-cape-${signal}`] = setFlag(signal, 'cape.panel', false);
}
for (const [key, field] of Object.entries(appearance.fields)) {
  const draft = draftState(key), saved = savedState(key);
  avatarEntities[`draft-${key}`] = { State: { fsmId: draft, current: '0', previous: '0' } };
  avatarEntities[`saved-${key}`] = { State: { fsmId: saved, current: '0', previous: '0' } };
  avatarEntities[`reset-look-${key}`] = changeState('avatar.reset', draft, 0);
  for (const index of field.options.keys()) {
    const signal = `${draft}.${index}`, commit = `save.${key}.${index}`;
    avatarEntities[`input-${signal}`] = input(signal);
    avatarEntities[`select-${signal}`] = changeState(signal, draft, index);
    avatarEntities[`preview-${signal}`] = setFlag(signal, appliedView, false);
    if (key === 'hair' || key === 'starter' && index === 1) {
      avatarEntities[`uncover-${signal}`] = changeState(signal, 'avatar.hat', 1);
    }
    avatarEntities[`when-${commit}`] = { EventWhen: {
      signal: commit, mode: 'level', armed: false, when: { kind: 'and', of: [flag(lookPending), state(draft, String(index))] },
    } };
    avatarEntities[`effect-${commit}`] = changeState(commit, saved, index);
    avatarConditions[signal] = { kind: 'or', of: [
      { kind: 'and', of: [flag(appliedView, false), state(draft, String(index))] },
      { kind: 'and', of: [flag(appliedView), state(saved, String(index))] },
    ] };
  }
}
for (const [index, presets] of appearance.starterDefaults.entries()) {
  for (const [key, value] of Object.entries(presets)) {
    avatarEntities[`starter-${index}-${key}`] = changeState(`looks.starter.${index}`, draftState(key), value);
  }
}
avatarEntities['look-finish'] = { EventWhen: { signal: 'looks.clear', mode: 'level', armed: false, when: flag(lookPending) } };
avatarEntities['look-clear'] = setFlag('looks.clear', lookPending, false);


const appearanceModels = new Map();
const rigBinary = await fs.readFile(path.join(root, 'public', original.src.replace('face-0000.gltf', 'shared-body.bin')));
for (const option of avatarFields.expression.options) {
  const variant = c.variants.find(variant => variant.id === option.face);
  assert.ok(variant, `missing facial recipe ${option.face}`);
  appearanceModels.set(option.face, JSON.parse(await fs.readFile(path.join(root, 'public', variant.src), 'utf8')));
}

function applyHeadwear(model, preset) {
  if (preset.id === 'cap') return;
  const head = model.nodes.find(node => node.name === 'Head');
  head.children = head.children.filter(index => !['cap-crown', 'cap-visor'].includes(model.nodes[index].name));
  const crown = model.nodes.find(node => node.name === 'hair-crown');
  crown.scale[1] *= 1.2;
  crown.translation[1] += 2.2;
}

function applyHandShape(model, preset) {
  for (const side of ['Left', 'Right']) {
    const hand = model.nodes.find(node => node.name === `${side}-hand`);
    hand.scale = hand.scale.map((value, axis) => value * preset.scale[axis]);
  }
}

let combinations = [[]];
for (const [, spec] of fieldEntries) {
  combinations = combinations.flatMap(previous => spec.options.map((_, index) => [...previous, index]));
}
const avatarAssets = [];
const avatarCharacters = [];
const capeActorBodies = {};
for (const indices of combinations) {
  const [expression, build, hat, hand] = indices;
  const key = `avatar-${indices.join('')}`;
  const face = avatarFields.expression.options[expression];
  const model = structuredClone(appearanceModels.get(face.face));
  applyBodyPreset(model, avatarFields.build.options[build]);
  applyHeadwear(model, avatarFields.hat.options[hat]);
  applyHandShape(model, avatarFields.hand.options[hand]);
  addAppearanceMeshes(model, appearance.headShapes, rigBinary);
  avatarAssets.push(await writeAvatarModel(key, model));
  capeActorBodies[key] = capeContract.avatar.bodyByIndex[build];

  avatarEntities[key] = {
    Transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
    Transform3D: { x: 0, y: 0, z: 0, rotY: 0.18 },
    Velocity: { vx: 0, vy: 0, angular: 0 },
    Model3D: { modelKey: key, scale: 1 },
    AnimState3D: { clip: 'idle', loop: true, speed: 1 },
    Tag: { flags: 1 }, Visibility: { visible: indices.join('') === defaults },
  };
  avatarCharacters.push({
    entity: key, idle: 'idle', walk: 'walk', nominalSpeedPerTick: 0.9221460884538626 / 60,
    gesture: { action: 'avatar.wave', clip: 'wave', durationMs: 4733.333333 },
  });
  const digits = indices.join('');
  const matchesDraft = { kind: 'and', of: fieldEntries.map(([field], index) => state(`avatar.${field}`, String(indices[index]))) };
  const commit = `commit.${key}`;
  avatarEntities[`apply-${key}`] = { EventWhen: {
    signal: commit, mode: 'level', armed: false,
    when: { kind: 'and', of: [flag(applyPending), matchesDraft] },
  } };
  avatarEntities[`commit-${key}`] = { Effect: { onSignal: commit, kind: 'set-state', targetId: appliedLook, value: digits } };
  avatarEntities[`clear-${key}`] = setFlag(commit, applyPending, false);
  avatarEntities[`confirm-${key}`] = setFlag(commit, appliedView, true);

  const signal = `show.${key}`;
  avatarEntities[`choose-${key}`] = { EventWhen: {
    signal, mode: 'edge', armed: false,
    when: { kind: 'or', of: [
      { kind: 'and', of: [flag(appliedView, false), matchesDraft] },
      { kind: 'and', of: [flag(appliedView), state(appliedLook, digits)] },
    ] },
  } };
  avatarEntities[`hide-${key}`] = { Effect: { onSignal: signal, kind: 'set-visible-tagged', tagMask: 1, value: false, order: 0 } };
  avatarEntities[`show-${key}`] = { Effect: { onSignal: signal, kind: 'set-visible', targetEntity: key, value: true, order: 1 } };
}

for (const [fieldIndex, [field, spec]] of fieldEntries.entries()) {
  spec.options.forEach((_, index) => {
    const action = `avatar.${field}.${index}`;
    const draftSelection = avatarConditions[action];
    const appliedSelections = combinations.filter(indices => indices[fieldIndex] === index)
      .map(indices => state(appliedLook, indices.join('')));
    avatarConditions[action] = { kind: 'or', of: [
      { kind: 'and', of: [flag(appliedView, false), draftSelection] },
      { kind: 'and', of: [flag(appliedView), { kind: 'or', of: appliedSelections }] },
    ] };
  });
}

const avatarStudio = {
  assets: avatarAssets, characters: avatarCharacters,
  links: { 'host.handsLab': 'hands-lab' },
  prefetchLinks: [],
  motionRoot, capeActorBodies,
  keys: {
    ArrowLeft: { dx: -1 }, ArrowRight: { dx: 1 }, ArrowUp: { dy: -1 }, ArrowDown: { dy: 1 },
    Space: { action: 'avatar.wave' },
  }, uiConditions: avatarConditions,
  framing: { minHalfWidth: 1.13, minHalfHeight: 1.01, pivotY: 0.84 },
  headFraming: { minHalfWidth: 0.44, minHalfHeight: 0.44, pivotY: 1.36 },
  layout: avatarLayout,
  manifest: { capabilities: ['j1-state', 't2-keybind', 't2-event-when', 't2-effect-apply', 't1-motion-apply', 't2-bounds-clamp', 't2-face-rotate'], entities: avatarEntities },
};
await fs.writeFile(path.join(scenes, 'avatar-studio.json'), JSON.stringify(avatarStudio, null, 2));
console.info('[avatar-scenes:commit]', { combinations: avatarAssets.length, defaults });

const hands = JSON.parse(await fs.readFile(path.join(here, 'hands-assets.json'), 'utf8'));
const handActions = [
  { id: 'cup', page: 'hands-lab', title: '拿杯', action: '拿起再放回' },
  { id: 'press', page: 'hands-press', title: '按按钮', action: '按下再松开' },
  { id: 'handoff', page: 'hands-handoff', title: '递物', action: '从右手递到左手' },
];
for (const entry of handActions) {
  const entities = structuredClone(common);
  entities.camera.Camera3D = {
    ...entities.camera.Camera3D, yaw: -.30, pitch: .08, orthoSize: .68, pivotY: 1.11, pivotZ: .12,
  };
  const conditions = {};
  const assets = [], characters = [];
  const fields = [
    ['build', bodyPresets.map(preset => preset.label), 1, '体型'],
    ['hand', avatarFields.hand.options.map(preset => preset.label), 0, '手形'],
  ];
  for (const [field, names, initial, title] of fields) {
    const fsmId = `hands.${field}`;
    entities[`state-${field}`] = { State: { fsmId, current: String(initial), previous: String(initial) } };
    names.forEach((_, index) => {
      const signal = `${fsmId}.${index}`;
      entities[`input-${signal}`] = input(signal);
      entities[`set-${signal}`] = { Effect: { onSignal: signal, kind: 'set-state', targetId: fsmId, value: String(index) } };
    });
  }
  for (const recipe of hands.recipes[entry.id]) {
    const { key, body, hand } = recipe;
    assets.push({ kind: 'model', key, src: original.src.replace('face-0000.gltf', `${key}.gltf`) });
    entities[key] = {
      Transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
      Transform3D: { x: 0, y: 0, z: 0 },
      Velocity: { vx: 0, vy: 0, angular: 0 },
      Model3D: { modelKey: key },
      AnimState3D: { clip: 'idle', loop: true, speed: 1 },
      Tag: { flags: 1 }, Visibility: { visible: body === 1 && hand === 0 },
    };
    characters.push({
      entity: key, idle: 'idle', walk: 'walk', nominalSpeedPerTick: .922 / 60,
      gesture: { action: 'hands.perform', clip: entry.id, durationMs: hands.duration * 1000 },
    });
    const signal = `show.${key}`;
    entities[`show-when-${key}`] = { EventWhen: {
      signal, mode: 'edge', armed: false,
      when: { kind: 'and', of: [state('hands.build', String(body)), state('hands.hand', String(hand))] },
    } };
    entities[`hide-${key}`] = { Effect: { onSignal: signal, kind: 'set-visible-tagged', tagMask: 1, value: false, order: 0 } };
    entities[`show-${key}`] = { Effect: { onSignal: signal, kind: 'set-visible', targetEntity: key, value: true, order: 1 } };
  }
  const ui = layout(true);
  ui.children[0].children = [
    { ...label('title', entry.title, 21), layout: { flex: 1 } },
    button('return-avatar', '全身编辑', 'host.avatarStudio', 'ghost', { minHeight: 44 }),
  ];
  ui.children[2].children = [group('hands-controls', { maxWidth: 560, gap: 6 }, [
    group('hand-labs', { direction: 'row', justify: 'center', gap: 6 }, handActions.map(tab =>
      tab.id === entry.id
        ? { ...label('current-action', tab.title), layout: { minWidth: 58 } }
        : button(`nav-${tab.id}`, tab.title, `host.hands.${tab.id}`, 'ghost', { minHeight: 44 }))),
    ...fields.map(([field, names, , title]) => featureRow(field, names, {
      namespace: 'hands', conditions, title, minHeight: 44,
    })),
    group('perform-action', { direction: 'row', justify: 'center' }, [
      button('perform', entry.action, 'hands.perform', 'ghost', { minHeight: 44, fx: [{ kind: 'ripple' }] }),
    ]),
  ])];
  const config = {
    assets, characters, uiConditions: conditions, layout: ui,
    keys: { Space: { action: 'hands.perform' } },
    links: {
      'host.avatarStudio': 'avatar-studio',
      ...Object.fromEntries(handActions.filter(tab => tab.id !== entry.id).map(tab => [`host.hands.${tab.id}`, tab.page])),
    },
    prefetchLinks: [], framing: { minHalfWidth: .45, minHalfHeight: .68 },
    manifest: { capabilities: ['j1-state', 't2-keybind', 't2-event-when', 't2-effect-apply'], entities },
  };
  await fs.writeFile(path.join(scenes, `${entry.page}.json`), JSON.stringify(config, null, 2));
}

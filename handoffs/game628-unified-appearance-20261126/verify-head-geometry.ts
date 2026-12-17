import {
  AmbientLight, AnimationMixer, Box3, Color, DirectionalLight, Group, LoadingManager, Mesh,
  MeshBasicMaterial, OrthographicCamera, Raycaster, Scene, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AppearancePresentation } from './appearance-presentation.js';
import type { Look } from './avatar-handoff.js';

const asset = (body:string) => `/appearance-preview/art/face-studio-20261120/avatar-${body}.gltf`;
const manager = new LoadingManager();
manager.setURLModifier(url => url.replace(/^\/appearance-preview\/art\/[^/]+\/\/art\//, '/art/'));
const loader = new GLTFLoader(manager);
const scene = new Scene();
const stage = new Group();
scene.add(stage, new AmbientLight(0xffe9ce, 2.2));
const key = new DirectionalLight(0xfff7e5, 1.8);
key.position.set(-65,88,140);
scene.add(key);
const fill = new DirectionalLight(0xc6d6eb,.85);
fill.position.set(65,20,-80);
scene.add(fill);
const renderer = new WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(256,256);
const camera = new OrthographicCamera(-47,47,47,-47,.1,350);
const look: Look = {starter:0,eyes:3,brows:3,nose:3,mouth:3,hair:32,hairColor:3,
  skin:0,iris:0,outfit:1,glasses:0,moustache:0,beard:0,headShape:0};
const yaw = [0,45,90];
const ray = new Raycaster();
const round = (value:number) => Math.round(value * 10000) / 10000;
const dimensions = (bounds:Box3) => bounds.getSize(new Vector3()).toArray().map(round);
const silhouette = new MeshBasicMaterial({color:0x121212});

function frontGap(head:Mesh, part:Mesh) {
  const center = new Box3().setFromObject(part,true).getCenter(new Vector3());
  ray.set(new Vector3(center.x,center.y,90),new Vector3(0,0,-1));
  const intersection=ray.intersectObject(head,false)[0];
  return intersection ? round(center.z-intersection.point.z) : null;
}
async function renderHeadBank() {
  const {scene:model} = await loader.loadAsync(asset('0100'));
  const headBone = model.getObjectByName('Head')!;
  const parts = headBone.children.filter((part):part is Mesh => part instanceof Mesh);
  for (const part of parts) stage.add(part);
  const visibility=parts.map(part=>part.visible);
  const head = stage.getObjectByName('head') as Mesh;
  const images: {starter:number;shape:number;mode:string;angle:number;image:string}[] = [];
  const fit = [];
  for (const starter of [0,1]) for (let shape=0;shape<12;shape++) for (const mode of ['bare','long','hat','outline']) {
    for (const [i,part] of parts.entries()) part.visible=visibility[i]!;
    const painter = new AppearancePresentation();
    painter.setLook({...look,starter,headShape:shape,hairColor:starter===1?3:0});
    painter.paint('avatar-0110',stage);
    const originalMaterial=head.material;
    for (const part of parts) {
      const hair=/^(hair-crown|back-hair|side-hair-|fringe-|hair-extra-)/.test(part.name);
      const hat=/^cap-/.test(part.name);
      if ((mode==='bare'&& (hair||hat)) || (mode==='long'&&hat) || (mode==='outline'&&part!==head)) part.visible=false;
    }
    if(mode==='outline') {
      head.material=silhouette;
      scene.background=new Color(0xffffff);
    } else scene.background=new Color(0xf6eddd);
    stage.updateMatrixWorld(true);
    if(mode==='bare') {
      const active=parts.filter(part=>part.visible);
      const gaps=Object.fromEntries(active.filter(part=>/^look-feature-(eyes|brows|nose|mouth)-/.test(part.name))
        .map(part=>[part.name,frontGap(head,part)]));
      const ears=active.filter(part=>/^ear-(?:-1|1)$/.test(part.name)).map(part=>{
        const {x,y,z}=part.position;
        ray.set(new Vector3(Math.sign(x)*80,y,z),new Vector3(-Math.sign(x),0,0));
        const hit=ray.intersectObject(head,false)[0];
        return {name:part.name,overlap:hit?round(Math.abs(hit.point.x)-Math.abs(x)+Math.abs(part.scale.x)):null};
      });
      fit.push({starter,shape,gaps,ears,headDimensions:dimensions(new Box3().setFromObject(head,true))});
    }
    for(const angle of yaw) {
      const radians=angle*Math.PI/180;
      camera.position.set(Math.sin(radians)*125,1,Math.cos(radians)*125);
      camera.lookAt(0,1,0);
      renderer.render(scene,camera);
      images.push({starter,shape,mode,angle,image:renderer.domElement.toDataURL(mode==='outline'?'image/png':'image/jpeg',.95)});
    }
    head.material=originalMaterial;
  }
  return {images,fit,partNames:parts.map(part=>part.name)};
}

async function measureBodies() {
  const results = [];
  for (const body of ['0010','0110','0210']) {
    const {scene:model,animations} = await loader.loadAsync(asset(body));
    const hips=model.getObjectByName('Hips')!;
    const mixer=new AnimationMixer(model);
    const torso = ['shirt-body','apron-front'].map(name=>model.getObjectByName(name)).filter((mesh):mesh is Mesh=>mesh instanceof Mesh);
    const nodes=['Hips','Spine','Spine1','Chest','Neck','Head','LeftShoulder','RightShoulder',
      'LeftUpperArm','RightUpperArm','LeftLowerArm','RightLowerArm','LeftHand','RightHand'];
    if (nodes.some(name=>!model.getObjectByName(name)) || torso.length===0) throw Error('Rig source changed');
    const point=new Vector3();
    function bounding(hOrigin:Vector3) {
      const box=new Box3();
      for (const mesh of torso) for(let index=0;index<mesh.geometry.attributes.position.count;index++) {
        mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld).sub(hOrigin);
        box.expandByPoint(point);
      }
      return box;
    }
    model.updateMatrixWorld(true);
    const rest=bounding(hips.getWorldPosition(new Vector3()));
    const shoulderSpan=model.getObjectByName('LeftUpperArm')!.getWorldPosition(new Vector3())
      .distanceTo(model.getObjectByName('RightUpperArm')!.getWorldPosition(new Vector3()));
    const samples = [];
    for(const clip of animations.filter(clip=>['idle','walk'].includes(clip.name))) {
      mixer.stopAllAction();
      const action=mixer.clipAction(clip).play();
      const union=new Box3();
      for(let i=0;i<60;i++) {
        mixer.setTime(clip.duration*i/60);
        model.updateMatrixWorld(true);
        union.union(bounding(hips.getWorldPosition(new Vector3())));
      }
      samples.push({clip:clip.name,count:60,min:union.min.toArray().map(round),max:union.max.toArray().map(round),size:dimensions(union)});
      action.stop();
    }
    const sockets:string[]=[];
    const skinMeshes:string[]=[];
    model.traverse(node => {
      if (/socket/i.test(node.name)) sockets.push(node.name);
      if ('isSkinnedMesh' in node) skinMeshes.push(node.name);
    });
    results.push({body,streetKeyPrefix:'street-player-performances-martial.v2.'+body+'.',
      nodes,sockets,skinMeshes,shoulderSpan:round(shoulderSpan),
      rest:{min:rest.min.toArray().map(round),max:rest.max.toArray().map(round),size:dimensions(rest)},samples});
  }
  return results;
}

Object.assign(globalThis,{renderHeadBank,measureBodies});

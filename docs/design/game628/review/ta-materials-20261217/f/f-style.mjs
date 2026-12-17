import { families, hullProfile, surfaceFamily } from './f-profiles.mjs';

const vertexStart=`
varying vec3 fWaxPosition;
varying vec3 fWaxNormal;
`;
const fragmentStart=`
varying vec3 fWaxPosition;
varying vec3 fWaxNormal;
uniform vec3 fWaxHue;
uniform vec3 fWaxInk;
uniform vec4 fWaxControls;
uniform float fWaxScale;
float fHash(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float fNoise(vec2 p) {
  vec2 cell=floor(p), v=fract(p);
  v=v*v*(3.0-2.0*v);
  return mix(mix(fHash(cell),fHash(cell+vec2(1,0)),v.x),
    mix(fHash(cell+vec2(0,1)),fHash(cell+vec2(1,1)),v.x),v.y);
}
float fLuma(vec3 rgb) { return dot(rgb,vec3(.2126,.7152,.0722)); }
`;
const pigment=`
  vec3 fPlane=abs(normalize(fWaxNormal));
  vec2 fUV=fWaxPosition.xz;
  if (fPlane.z>=max(fPlane.x,fPlane.y)) fUV=fWaxPosition.xy;
  else if (fPlane.x>fPlane.y) fUV=fWaxPosition.zy+vec2(.37,.13);
  vec2 fBrush=(mat2(.83,.56,-.56,.83)*fUV)*fWaxScale;
  // Fade fine streaks when a pixel footprint covers multiple strokes.
  float fPitch=max(length(dFdx(fBrush)),length(dFdy(fBrush)));
  float fFine=1.0-smoothstep(.085,.29,fPitch);
  float fBroad=1.0-smoothstep(.22,.7,fPitch);
  float fTone=(fNoise(fBrush*vec2(.74,3.9))-.5)*fBroad;
  fTone+=(fNoise(fBrush*vec2(2.8,15.0))-.5)*.43*fFine;
  diffuseColor.rgb*=fWaxHue*(1.0+fTone*fWaxControls.x);
`;
const shade=`
  float fLight=fLuma(reflectedLight.directDiffuse);
  float fIndirect=fLuma(reflectedLight.indirectDiffuse);
  float fShade=1.0-smoothstep(.12,.58,fLight/max(.05,fLight+fIndirect));
  float fSurface=fLuma(outgoingLight);
  vec3 fShadow=outgoingLight*vec3(1.06,.90,1.23);
  outgoingLight=mix(outgoingLight,fShadow,fShade*fWaxControls.w*smoothstep(.035,.23,fSurface));
  float fFacing=abs(dot(normalize(vViewPosition),normalize(nonPerturbedNormal)));
  float fRim=1.0-smoothstep(.065,.23,fFacing);
  outgoingLight=mix(outgoingLight,fWaxInk*(.53+.75*min(fSurface,1.0)),fRim*fWaxControls.z);
`;
function linearColor(hex) {
  return [1,3,5].map(start=>{
    const s=parseInt(hex.slice(start,start+2),16)/255;
    return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;
  });
}
function decorate(base, family) {
  const result=base.clone();
  const f=families[family];
  const compile=base.onBeforeCompile;
  const originalKey=base.customProgramCacheKey();
  result.onBeforeCompile=(shader,gl)=>{
    compile.call(base,shader,gl);
    Object.assign(shader.uniforms,{
      fWaxHue:{value:f.hue},fWaxInk:{value:linearColor(f.ink)},fWaxScale:{value:f.scale},
      fWaxControls:{value:[f.grain,f.rough,f.edge,f.shadow]}
    });
    shader.vertexShader=vertexStart+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfWaxPosition=position; fWaxNormal=normal;');
    shader.fragmentShader=fragmentStart+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+pigment)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,fWaxControls.y,.28);')
      .replace('#include <opaque_fragment>',shade+'\n#include <opaque_fragment>');
  };
  result.customProgramCacheKey=()=>originalKey+'|g628-wax-object-v1';
  return result;
}
const hullVertex=`
uniform vec2 fSize; uniform float fWidth;
void main() {
  vec4 p=modelViewMatrix*vec4(position,1.0);
  vec4 current=projectionMatrix*p;
  vec3 nn=normalize(normalMatrix*normal);
  vec4 toward=projectionMatrix*vec4(p.xyz+nn*.04,1.0);
  vec2 direction=(toward.xy/toward.w-current.xy/current.w)*fSize;
  float len=length(direction);
  if(len>.0001)current.xy+=((direction/len)*fWidth*2.0/fSize)*current.w;
  gl_Position=current;
}
`;
const hullFragment=`
uniform vec3 fInk; uniform float fOpacity;
void main() {
  gl_FragColor=vec4(fInk,fOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createStyle() {
  const tracked=new Map(), pool=new Map(), familiesSeen={};
  const size=[1440,810];
  let lastScan=-Infinity, firstDraw, lastMode, hulls=0;
  function lease(base,family) {
    let bucket=pool.get(base);
    if(!bucket) pool.set(base,bucket=new Map());
    let item=bucket.get(family);
    if(!item) bucket.set(family,item={material:decorate(base,family),refs:0});
    item.refs++;
    return {base,family,item};
  }
  function detach(mesh,state) {
    if(mesh.material===state.styled) mesh.material=state.original;
    if(state.outline) {
      mesh.remove(state.outline);
      state.outline.material.dispose();
      hulls--;
    }
    for(const {base,family,item} of state.leases){
      if(--item.refs) continue;
      item.material.dispose();
      const bucket=pool.get(base);
      bucket.delete(family);
      if(!bucket.size)pool.delete(base);
    }
    tracked.delete(mesh);
  }
  function discover(mesh,entity,key,ShaderMaterial,live) {
    if(!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.userData.fWaxHull) return;
    live.add(mesh);
    const prior=tracked.get(mesh);
    if(prior?.styled===mesh.material)return;
    if(prior)detach(mesh,prior);
    const original=mesh.material;
    const list=Array.isArray(original)?original:[original];
    const leases=[];
    const output=list.map(base=>{
      if(!base?.isMeshStandardMaterial || base.transparent || base.alphaTest>.01) return base;
      const family=surfaceFamily({entity,key,node:mesh.name,name:base.name,hint:mesh.userData.fWaxFamily});
      if(!family)return base;
      const token=lease(base,family);
      leases.push(token);
      return token.item.material;
    });
    if(!leases.length)return;
    const styled=Array.isArray(original)?output:output[0];
    let outline;
    const config=list.length===1&&mesh.geometry.attributes.normal&&hullProfile(key,list[0].name);
    if(config&&hulls<8&&ShaderMaterial&&!mesh.morphTargetInfluences){
      outline=mesh.clone(false);
      outline.position.set(0,0,0);outline.rotation.set(0,0,0);outline.scale.set(1,1,1);
      outline.userData={fWaxHull:true};
      outline.matrixAutoUpdate=true;
      outline.updateMatrix();
      outline.castShadow=false;outline.receiveShadow=false;
      outline.raycast=()=>{};
      outline.material=new ShaderMaterial({
        vertexShader:hullVertex,fragmentShader:hullFragment,side:1,transparent:true,depthWrite:false,
        uniforms:{fSize:{value:size},fWidth:{value:config.width},fInk:{value:linearColor(config.ink)},fOpacity:{value:config.opacity}}
      });
      mesh.add(outline);
      hulls++;
    }
    mesh.material=styled;
    tracked.set(mesh,{original,styled,leases,outline,key});
  }
  return {
    sync(view,enable,ShaderMaterial){
      const canvas=view.gl.domElement;
      size[0]=canvas.width;size[1]=canvas.height;
      const now=performance.now();
      firstDraw??=now;
      if(!enable) {
        if(lastMode)for(const [mesh,state] of tracked)detach(mesh,state);
        lastMode=false;
        return;
      }
      if(now-firstDraw<850 || (lastMode&&now-lastScan<400)) return;
      lastMode=true;
      lastScan=now;
      const live=new Set();
      for(const [id,model] of view.models?.instances??[]){
        const key=view.models.keyOf.get(id);
        if(!key||!model.visible||model.position.distanceToSquared(view.cameras.current.position)>1764)continue;
        model.traverse(mesh=>discover(mesh,id,key,ShaderMaterial,live));
      }
      for(const [id,mesh] of view.meshes??[]) if(mesh.visible)discover(mesh,id,'',ShaderMaterial,live);
      for(const [mesh,state] of tracked)if(!live.has(mesh))detach(mesh,state);
    },
    stats(){
      for(const k of Object.keys(familiesSeen))delete familiesSeen[k];
      const keys=new Set();
      for(const {leases,key} of tracked.values()){
        if(key)keys.add(key);
        for(const {family} of leases)familiesSeen[family]=(familiesSeen[family]??0)+1;
      }
      return {meshes:tracked.size,baseMaterials:pool.size,hulls,families:{...familiesSeen},keys:[...keys].sort()};
    }
  };
}

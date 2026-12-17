// Project a deterministic canopy into the day textures. Night blending owns the result.
export function crayonSurface(ctx, id) {
  let seed=347;
  function rand(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  ctx.save();
  ctx.globalCompositeOperation='source-over';
  const floor=id==='r4-home-floor';
  if (!floor) {
    ctx.fillStyle='rgba(255,177,103,.16)';
    ctx.fillRect(0,0,1000,1000);
  }
  for(let i=0;i<4200;i++) {
    const x=rand()*1000,y=rand()*1000;
    ctx.lineWidth=.7+rand()*2;
    ctx.strokeStyle=rand()<.5?'rgba(255,243,178,.17)':'rgba(135,58,68,.075)';
    ctx.beginPath();
    ctx.moveTo(x,y);
    if(floor)ctx.lineTo(x+18+rand()*72,y+rand()*2);
    else ctx.lineTo(x+5+rand()*14,y-9-rand()*13);
    ctx.stroke();
  }
  if(floor){
    ctx.fillStyle='rgba(103,47,92,.26)';
    ctx.fillRect(0,0,1000,18);
    ctx.fillRect(0,0,87,1000);
  }else{
    const head=id==='r4-back-head';
    const side=id.includes('left-wall')||id.includes('right-wall');
    const w=head||side?1:2.5;
    const h=head?3.6:1;
    ctx.scale(w,h);
    // Almond-shaped strokes with cooler, offset penumbra.
    for(let n=0;n<(side?10:6);n++){
      const x=rand()*1000/w;
      const y=rand()*(side?130:75);
      for(let j=0;j<13;j++){
        ctx.save();
        ctx.translate(x+rand()*144-72,y+rand()*109-24);
        ctx.rotate(rand()*2.8-.45);
        ctx.scale(.6+rand()*.9,.6+rand()*.8);
        ctx.fillStyle='rgba(117,74,151,.31)';
        ctx.beginPath();
        ctx.moveTo(0,-29);
        ctx.quadraticCurveTo(-24,-3,1,27);
        ctx.quadraticCurveTo(20,1,0,-29);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

const tuned = new WeakSet();
export function applyFurniture(renderer) {
  for(const [name,root] of renderer.models.instances){
    if(tuned.has(root)||!name.startsWith('r4-')&&!name.startsWith('annex-')&&!name.startsWith('home-suite-')) continue;
    const wood=/worktop|cabinet|stool|pergola|seating|sill/.test(name);
    const yard=name.startsWith('annex-');
    const paving=name.startsWith('annex-yard-tile');
    const pattern=paving?'paving':wood?'wood':yard?'garden':'linen';
    root.traverse(mesh=>{
      if(!mesh.isMesh) return;
      for(const mat of [mesh.material].flat()){
        if(!mat||tuned.has(mat))continue;
        const previous=mat.onBeforeCompile;
        const cacheKey=mat.customProgramCacheKey();
        mat.customProgramCacheKey=()=>cacheKey+'-crayon-'+pattern;
        mat.onBeforeCompile=function(shader, context){
          previous.call(this,shader,context);
          shader.vertexShader='varying vec3 waxLocal;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nwaxLocal='+(paving?'(modelMatrix*vec4(position,1.)).xyz':'position')+';');
          shader.fragmentShader='varying vec3 waxLocal;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`
            vec2 waxUV = vec2(waxLocal.x+waxLocal.y*.7,waxLocal.z+waxLocal.y);
            float waxStreak = sin(waxUV.y*131.+sin(waxUV.x*7.)*2.+sin(waxUV.y*39.));
            float pigment = fract(sin(dot(floor(waxUV*278.),vec2(23.04,17.77)))*706.1);
            float rim = pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
            outgoingLight *= 1.+(pigment-.5)*.095+waxStreak*${wood?'.064':'.018'};
            outgoingLight *= ${wood?'vec3(1.23,1.10,.96)':yard?'vec3(1.15,1.08,.92)':'vec3(1.07,1.01,.97)'};
            outgoingLight=mix(outgoingLight,vec3(.088,.038,.091),.36*rim);
            ${paving?`
              vec2 p = waxLocal.xz;
              float border=smoothstep(1.5,2.5,abs(p.x-55.5));
              float canopy=sin(14.*p.y+7.*p.x)+sin(24.*p.x-11.*p.y)+.6*sin(31.*p.y+19.*p.x);
              float shade=smoothstep(.02,.33,canopy)*max(border,1.-smoothstep(-63.8,-62.1,p.y));
              float bench=1.-smoothstep(.42,1.1,length((p-vec2(55.76,-63.95))*vec2(1.,1.9)));
              outgoingLight=mix(outgoingLight,vec3(.128,.08,.183),shade*.42+bench*.52);
            `:''}
            #include <opaque_fragment>`);
        };
        mat.needsUpdate=true;
        tuned.add(mat);
      }
    });
    tuned.add(root);
  }
}

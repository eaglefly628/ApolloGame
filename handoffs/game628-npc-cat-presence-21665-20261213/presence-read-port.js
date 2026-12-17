Object.defineProperty(window,"npcPresence",{value:()=>{
  const ids=[...El.map(r=>r.id),...['cat-sleep-idle','cat-ginger-idle','cat-floor-idle'].map(id=>'town-block-03/'+id)];
  const actors=ids.map(id=>{
    const pool=Yi.models,root=pool.instance(id),anim=pool.anims.get(id),nodes=[];
    root?.traverse(node=>{if(/shoulder|hand|paw|head|root/i.test(node.name)&&nodes.length<36){const p=node.getWorldPosition(new k());nodes.push({name:node.name,position:node.position.toArray(),quaternion:node.quaternion.toArray(),world:p.toArray()});}});
    return{id,pose:te.getComponent(id,'Transform3D'),visibility:te.getComponent(id,'Visibility'),state:te.getComponent(id,'AnimState3D'),model:te.getComponent(id,'Model3D'),instance:!!root,rootVisible:root?.visible,clip:anim?.clip,mixerTime:anim?.mixer.time,action:anim?.action?{time:anim.action.time,weight:anim.action.getEffectiveWeight(),running:anim.action.isRunning(),clip:anim.action.getClip().name}:null,nodes};
  });
  return structuredClone({actors,instanceIds:[...Yi.models.instances.keys()].filter(id=>id.startsWith('resident-')||id.includes('cat-')),stream:an.snapshot(),logical:ue.report(),place:ne.place});
}});

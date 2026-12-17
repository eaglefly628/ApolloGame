"""Apply the F walking port to the current ordinary title bundle."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess

PARENT = "c0b48b1c7c631d822cd23853a06222019727e55c038591f26a870eb984dd1f64"
here = Path(__file__).resolve().parent
sha = lambda data: hashlib.sha256(data).hexdigest()


def replace(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Expected a single matching runtime anchor: {old}")
    return source.replace(old,new,1)


def transform(town):
    def swap(old,new):
        nonlocal town
        town=replace(town,old,new)

    swap('de=new M3("p1",window,re),me=new Hf', '''de=new M3("p1",window,re);
let walkEdge,walkTurning=false,walkWasOnStreet=false,walkWaitingRelease=false,walkId=0;
const walkKeys=new Set();
const walkTrace=new URLSearchParams(window.parent.location.search).get("tapTrace")==="1";
const walkStep=createStepDriver(walkTrace?detail=>window.dispatchEvent(new CustomEvent("game628:tap-step",{detail})):undefined);
function walkPress(direction){
  walkEdge={...direction,id:++walkId,merged:walkEdge?walkEdge.merged+1:0};
}
window.addEventListener("keydown",event=>{
  const movement=re[event.code];
  if(movement&&!event.repeat&&!walkKeys.has(event.code)&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
    walkKeys.add(event.code);walkPress(movement);
  }
},true);
window.addEventListener("keyup",event=>walkKeys.delete(event.code),true);
window.addEventListener("blur",()=>{walkKeys.clear();walkEdge=undefined;walkStep.reset("blur")});
const me=new Hf''')
    old = ('const Ee=(Oe=ke==null?void 0:ke.commandsForTick(F)[0])==null?void 0:Oe.move,Ce='
           'homeRoom.active||pe.matches||G||be||e.open||d||u||He||O||L||ne.confirmation||ue.speaking||I.busy()?{dx:0,dy:0}:'
           'Ee&&(Ee.dx||Ee.dy)?Ee:((Qe=ae[0])==null?void 0:Qe.move)??{dx:0,dy:0};'
           'return homeNav.move=Ce,z==null||z.update(!transport?.mounted&&!!(Ce.dx||Ce.dy)),transport?')
    swap(old,'''const Ee=(Oe=ke==null?void 0:ke.commandsForTick(F)[0])==null?void 0:Oe.move;
const interrupted=homeRoom.active||pe.matches||G||be||e.open||d||u||He||O||L||ne.confirmation||ue.speaking||I.busy();
let Ce=interrupted?{dx:0,dy:0}:Ee&&(Ee.dx||Ee.dy)?Ee:((Qe=ae[0])==null?void 0:Qe.move)??{dx:0,dy:0};
homeNav.move=Ce;
const onStreet=ne.place==="street"&&!ne.room;
if(onStreet&&!walkWasOnStreet)walkWaitingRelease=!!(Ce.dx||Ce.dy);
walkWasOnStreet=onStreet;
if(!(Ce.dx||Ce.dy))walkWaitingRelease=false;
const plan=walkStep.advance({at:F,pose:q,held:Ce,edge:walkEdge,
  enabled:!interrupted&&!walkWaitingRelease&&document.documentElement.dataset.pauseOverlay!=="true"&&onStreet&&!transport?.mounted&&aA({x:q.x,y:0,z:q.y},b),
  running:f||z?.running(),speed:qt.motion.walk/me.tickRate,inputGain:Math.hypot(Ce.dx,Ce.dy)||1,
  yaw:Yi.modelYaw.get("player")});
walkEdge=undefined;
if(plan)Ce={dx:plan.dx,dy:plan.dy};
z?.update(!transport?.mounted&&!!(Ce.dx||Ce.dy));
if(plan)Q.speed=plan.speed;
walkTurning=!!plan?.facing;
if(plan?.facing){
  const facing=te.getComponent("player","FaceDir");
  if(facing)Object.assign(facing,{x:plan.facing.dx,y:plan.facing.dy});
}
return transport?''')
    swap('e.addEventListener("blur",u),{update:d,dispose()', 'e.addEventListener("blur",u),{update:d,running:()=>a.size>0,dispose()')
    swap('ke=new E3("p1",l,{mode:"drag",deadZone:6,range:50});', '''ke=new E3("p1",l,{mode:"drag",deadZone:6,range:50});
let walkTouchMoved=false;
l.addEventListener("pointermove",event=>{
  if(event.pointerId!==ke.pointer)return;
  const {x,y}=ke.offset;
  const axis=value=>Math.abs(value)<=ke.deadZone?0:Math.sign(value)*Math.min(1,(Math.abs(value)-ke.deadZone)/(ke.range-ke.deadZone));
  const direction={dx:axis(x),dy:axis(y)};
  const moved=!!(direction.dx||direction.dy);
  if(moved&&!walkTouchMoved)walkPress(direction);
  walkTouchMoved=moved;
});
l.addEventListener("pointerup",event=>{if(event.pointerType!=="mouse")walkTouchMoved=false;});
l.addEventListener("pointercancel",event=>{
  if(event.pointerType==="mouse")return;
  walkTouchMoved=false;walkEdge=undefined;walkStep.reset("touch cancelled");
});''')
    swap('function Ph(){kr=Nh=q.x', 'function Ph(){walkStep.reset("scene transition");kr=Nh=q.x')
    swap('me.attachRenderer(Yi,Mt);transport=', '''bindGroundPresentation(Yi,()=>ne.place==="street"&&!ne.room&&!d&&!u&&!transport?.mounted&&aA({x:q.x,y:0,z:q.y},b));
Yi.g628TapPose=()=>{walkStep.observe(q);return walkStep.pose()};
Yi.g628TapTurning=()=>walkTurning;
me.attachRenderer(Yi,Mt);transport=''')
    swap('const oe=Ae(R.entityId,X);Q.position.set','const originalPose=Ae(R.entityId,X),oe=this.g628PresentGroundPose?.(R.entityId,originalPose)??originalPose;Q.position.set')
    anchor=('Se=z?{x:z.x,y:z.y,z:z.z}:U?{x:U.x,y:U.y,z:U.z}:'
            '{x:T.pivotX??q.x,y:T.pivotY??q.y,z:T.pivotZ??q.z},ue=')
    swap(anchor,anchor.replace("Se=","originalPivot=",1).removesuffix("ue=")+
         'Se=this.g628PresentGroundPivot?.(originalPivot,T.mode==="orbit"&&!C.frame&&!z&&!U)??originalPivot,ue=')
    swap('const he=e.getComponent(R.entityId,"AnimState3D"),Ie=e.getComponent', '''const liveAnim=e.getComponent(R.entityId,"AnimState3D");
const tap=R.entityId==="player"?this.g628TapPose?.():undefined;
if(tap){
  const direction=tap.direction;
  const offset=direction?((oe.x-originalPose.x)*direction.dx+(oe.z-originalPose.z)*direction.dy):0;
  Q.userData.g628TapPose={...tap,renderPhase:((tap.phase+offset/1.289)%1+1)%1};
}
const he=tap?.active&&liveAnim&&["idle","walk"].includes(liveAnim.clip)?
 {...liveAnim,clip:"walk",speed:1,loop:!0}:
 tap?.owns&&tap.state==="settle"&&liveAnim&&["idle","walk"].includes(liveAnim.clip)?
 {...liveAnim,clip:"idle",speed:1,loop:!0}:liveAnim;
const Ie=e.getComponent''')
    swap('a.reset(),c&&(a.time=DD(l,t.clip)*o.duration)',
         'if(e==="player"&&this.instances.get(e)?.userData.g628TapPose?.owns&&t.loop!==!1&&retargetGroundBlend(i,e,t.clip,a,Xl)){i.action=a;i.clip=t.clip;a.timeScale=t.speed??1;return}a.reset(),c&&(a.time=DD(l,t.clip)*o.duration)')
    swap('A==null||A.restore(),A?A.advance(f.clip',
         'tickGroundBlend(f,u==="player"&&this.instances.get(u)?.userData.g628TapPose?.owns?t*1.9:t),A==null||A.restore(),A?A.advance(f.clip')
    swap('LD(ar,Fs,c);this.modelYaw.set(R.entityId,Hi)',
         'LD(ar,Fs,R.entityId==="player"&&this.g628TapTurning?.()?c*1.55:c);this.modelYaw.set(R.entityId,Hi)')
    swap('const t=G2(e),i=W2(e);let s;const r=new Z2(e,"balanced-stop")','''const t=G2(e),i=W2(e);let s,pivotUndo,pivotFrame,lastFootPose;
const legs=["Left","Right"].map((side,index)=>{
  const foot=n.getObjectByName(side+"Foot"),lower=foot.parent,upper=lower.parent;
  return {foot,lower,upper,shoe:Th(foot,e.shoes[index])};
});
const pivotNodes=[e.hips,...legs.flatMap(({foot,lower,upper})=>[upper,lower,foot])];
function turnPose(tap){
  const read=()=>legs.map(({foot})=>({position:Rn(foot),rotation:kp(foot)}));
  if(!tap?.turn){pivotFrame=undefined;lastFootPose=read();return}
  const turn=tap.turn,angle=(turn.to-turn.from+3*Math.PI)%(2*Math.PI)-Math.PI;
  if(!pivotFrame||pivotFrame.heading!==turn.to||pivotFrame.yaw!==turn.from){
    const root=Rn(n),from=lastFootPose??read(),rot=new rt().setFromAxisAngle(Jg,angle);
    const to=from.map(p=>({position:p.position.clone().sub(root).applyQuaternion(rot).add(root),rotation:rot.clone().multiply(p.rotation)}));
    pivotFrame={from,to,support:turn.support,heading:turn.to,yaw:turn.from};
  }
  const moved=(n.rotation.y-turn.from+3*Math.PI)%(2*Math.PI)-Math.PI;
  const progress=Math.abs(angle)>1e-5?Math.min(1,Math.abs(moved/angle)):1;
  const targets=pivotFeet(pivotFrame,progress).map((target,index)=>{
    const leg=legs[index],scale=leg.foot.getWorldScale(new k).x;
    const sole=Math.min(...leg.shoe.points.map(point=>point.clone().multiplyScalar(scale).applyQuaternion(target.rotation).y));
    target.position.y=Math.max(target.position.y,n.matrixWorld.elements[13]-sole);
    return {ankle:target.position,q:target.rotation};
  });
  pivotUndo=pivotNodes.map(node=>[node.position.clone(),node.quaternion.clone()]);
  Q2(e.hips,legs,targets);
  lastFootPose=read();
}
const r=new Z2(e,"balanced-stop")''')
    swap('restore(){i.restore(),t.restore(),r.restore(),K2(e)}','''restore(){
  if(pivotUndo){
    pivotNodes.forEach((node,index)=>{node.position.copy(pivotUndo[index][0]);node.quaternion.copy(pivotUndo[index][1])});
    n.updateWorldMatrix(!0,!0);pivotUndo=undefined;
  }
  i.restore();t.restore();r.restore();K2(e);
}''')
    swap('advance(a,c,l,h,d){const u=n.getWorldPosition(new k),f=s?Math.hypot(u.x-s.x,u.z-s.z):0;if(s=u,','''advance(a,c,l,h,d){
const u=n.getWorldPosition(new k),f=s?Math.hypot(u.x-s.x,u.z-s.z):0,tap=n.userData.g628TapPose;
if(tap?.active&&a==="walk"&&c){
  s=u;c.time=tap.renderPhase*c.getClip().duration;
  const speed=c.timeScale;c.timeScale=0;l.update(h);c.timeScale=speed;return;
}
if(s=u,''')
    swap('u=t.apply(d?a:"outside",c),f=ul||d?void 0:r.apply(a,c,oA,l),p=i.sample(a,l,d&&!u&&a==="walk");if(nB',
         'tap=n.userData.g628TapPose,u=t.apply(d&&!tap?.owns?a:"outside",c),f=ul||d||tap?.owns?void 0:r.apply(a,c,oA,l),p=i.sample(a,l,d&&!tap?.owns&&!u&&a==="walk");if(d)turnPose(tap);if(nB')
    return ('''import {createStepDriver} from "./f-walk-step.mjs";
import {pivotFeet} from "./f-walk-pivot.mjs";
import {bindGroundPresentation} from "./f-walk-presentation.mjs";
import {retargetGroundBlend,tickGroundBlend} from "./f-walk-blend.mjs";
'''+town).encode()


def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument("parent",type=Path)
    a.add_argument("output",type=Path)
    a.add_argument("--expect",default=PARENT)
    opts=a.parse_args()
    parent,output=opts.parent.resolve(),opts.output.resolve()
    info=json.loads((parent/"build-info.json").read_text())
    if info["fingerprint"]!=opts.expect or output.exists() or output.is_relative_to(parent):
        raise ValueError("Use the verified parent and a new isolated directory")
    entry,=re.findall(r'src="/(assets/town-[^"]+\.js)"',(parent/"play.html").read_text())
    files={entry:transform((parent/entry).read_text())}
    for name,origin in {"step":"step-driver","pivot":"pivot-pose","presentation":"presentation","blend":"ground-blend"}.items():
        files[f"assets/f-walk-{name}.mjs"]=(here/f"{origin}.mjs").read_bytes()
    for body in files.values():
        subprocess.run(["node","--input-type=module","--check"],input=body,check=True)
    subplot={k:sha(v) for k,v in files.items()}
    fingerprint=sha(json.dumps({"parent":opts.expect,"files":subplot},sort_keys=True).encode())
    shutil.copytree(parent,output)
    for name,body in files.items():
        path=output/name
        path.unlink(missing_ok=True)
        path.write_bytes(body)
    info.update(buildId="G628-F-WALK-"+fingerprint[:16],fingerprint=fingerprint,
                fWalk={"parent":opts.expect,"entryBeforeSha256":sha((parent/entry).read_bytes()),"changes":subplot})
    (output/"build-info.json").write_text(json.dumps(info,indent=2,ensure_ascii=False)+"\n")
    print(info["buildId"],fingerprint)


if __name__=="__main__":
    main()

"""Create an isolated short-step candidate from the exact 21697 R3 tree."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

EXPECTED = "ecfa1ea9d989e509ccf812e7c1114b463ecd8c2e1e0d7c9d18a48f0d3201cb3b"
parent, out = map(Path, sys.argv[1:])
sha = lambda data: hashlib.sha256(data).hexdigest()


def fingerprint(tree):
    files = {p.relative_to(tree).as_posix(): sha(p.read_bytes()) for p in tree.rglob("*")
             if p.is_file() and p != tree / "build-info.json"}
    return sha(json.dumps(files, sort_keys=True).encode())


info = json.loads((parent / "build-info.json").read_text())
assert info["fingerprint"] == EXPECTED and fingerprint(parent) == EXPECTED
asset, = re.findall(r'<script[^>]+src="/(assets/town-[^"]+\.js)"', (parent / "play.html").read_text())
bundle = (parent / asset).read_text()


def patch(anchor, replacement):
    global bundle
    assert bundle.count(anchor) == 1, anchor
    bundle = bundle.replace(anchor, replacement, 1)


init = """let tapEdge,tapInputId=0,tapTurning=false;
const tapKeys=new Set();
const tapTrace=new URLSearchParams(window.parent.location.search).get("tapTrace")==="1";
const tapDriver=createStepDriver(tapTrace?detail=>window.dispatchEvent(new CustomEvent("game628:tap-step",{detail})):undefined);
const tapDown=event=>{
  const direction=re[event.code];
  if(direction&&!tapKeys.has(event.code)&&!event.repeat&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
    tapKeys.add(event.code);
    tapEdge={...direction,id:++tapInputId,merged:tapEdge?tapEdge.merged+1:0};
  }
};
const tapBlur=()=>{tapKeys.clear();tapEdge=undefined;tapDriver.reset("blur")};
window.addEventListener("keydown",tapDown,true);
window.addEventListener("keyup",event=>tapKeys.delete(event.code),true);
window.addEventListener("blur",tapBlur);
"""
patch('de=new M3("p1",window,re),me=new Hf', 'de=new M3("p1",window,re);'+init+'const me=new Hf')
anchor = 'const Ee=(Oe=ke==null?void 0:ke.commandsForTick(F)[0])==null?void 0:Oe.move,Ce=homeRoom.active||taskUiOpen()||pe.matches||G||be||e.open||d||u||He||O||L||ne.confirmation||ue.speaking||I.busy()?{dx:0,dy:0}:Ee&&(Ee.dx||Ee.dy)?Ee:((Qe=ae[0])==null?void 0:Qe.move)??{dx:0,dy:0};return z==null||z.update(!transport?.mounted&&!!(Ce.dx||Ce.dy)),transport?'
patch(anchor, '''const Ee=(Oe=ke==null?void 0:ke.commandsForTick(F)[0])==null?void 0:Oe.move;
const interrupted=homeRoom.active||taskUiOpen()||pe.matches||G||be||e.open||d||u||He||O||L||ne.confirmation||ue.speaking||I.busy()||document.documentElement.dataset.pauseOverlay==="true";
let Ce=interrupted?{dx:0,dy:0}:Ee&&(Ee.dx||Ee.dy)?Ee:((Qe=ae[0])==null?void 0:Qe.move)??{dx:0,dy:0};
const running=f||z?.running();
const plan=tapDriver.advance({at:F,pose:q,held:Ce,edge:tapEdge,
 enabled:!interrupted&&!ne.room&&ne.place==="street"&&!transport?.mounted&&aA({x:q.x,y:0,z:q.y},b)&&!(Ee?.dx||Ee?.dy),
 running,speed:qt.motion.walk/me.tickRate,yaw:Yi.modelYaw.get("player")});
tapEdge=undefined;
if(plan)Ce={dx:plan.dx,dy:plan.dy};
z?.update(!transport?.mounted&&!!(Ce.dx||Ce.dy));
if(plan)Q.speed=plan.speed;
tapTurning=!!plan?.facing;
if(plan?.facing){const facing=te.getComponent("player","FaceDir");if(facing)Object.assign(facing,{x:plan.facing.dx,y:plan.facing.dy});}
return transport?''')
patch('e.addEventListener("blur",u),{update:d,dispose()', 'e.addEventListener("blur",u),{update:d,running:()=>a.size>0,dispose()')
patch('me.attachRenderer(Yi,Mt);transport=', '''Yi.g628TapPose=()=>{tapDriver.observe(q);return tapDriver.pose()};
Yi.g628TapTurning=()=>tapTurning;
me.attachRenderer(Yi,Mt);transport=''')
patch('function Ph(){kr=Nh=q.x', 'function Ph(){tapDriver.reset("scene transition");kr=Nh=q.x')
patch('const he=e.getComponent(R.entityId,"AnimState3D"),Ie=e.getComponent',
      '''const liveAnim=e.getComponent(R.entityId,"AnimState3D");
const tap=R.entityId==="player"?this.g628TapPose?.():undefined;
if(tap){
  const direction=tap.direction;
  const offset=direction&&(oe.x-originalPose.x)*direction.dx+(direction?(oe.z-originalPose.z)*direction.dy:0);
  Q.userData.g628TapPose={...tap,renderPhase:((tap.phase+(Number.isFinite(offset)?offset/1.289:0))%1+1)%1};
}
const he=tap?.active&&liveAnim&&["idle","walk"].includes(liveAnim.clip)?
 {...liveAnim,clip:"walk",speed:1,loop:!0}:
 tap?.owns&&tap.state==="settle"&&liveAnim&&["idle","walk"].includes(liveAnim.clip)?
 {...liveAnim,clip:"idle",speed:1,loop:!0}:liveAnim;
const Ie=e.getComponent''')
patch('advance(a,c,l,h,d){const u=n.getWorldPosition(new k),f=s?Math.hypot(u.x-s.x,u.z-s.z):0;if(s=u,',
      '''advance(a,c,l,h,d){const u=n.getWorldPosition(new k),f=s?Math.hypot(u.x-s.x,u.z-s.z):0;
const tap=n.userData.g628TapPose;
if(tap?.active&&a==="walk"&&c){
  s=u;c.time=tap.renderPhase*c.getClip().duration;
  const speed=c.timeScale;c.timeScale=0;l.update(h);c.timeScale=speed;return;
}
if(s=u,''')
patch('u=t.apply(d?a:"outside",c),f=ul||d?void 0:r.apply(a,c,oA,l),p=i.sample(a,l,d&&!u&&a==="walk");stabilize(a,c,d);',
      'tapOwns=n.userData.g628TapPose?.owns,u=t.apply(d&&!tapOwns?a:"outside",c),f=ul||d||tapOwns?void 0:r.apply(a,c,oA,l),p=i.sample(a,l,d&&!tapOwns&&!u&&a==="walk");stabilize(a,c,d&&!tapOwns);')
patch('LD(ar,Fs,c);this.modelYaw.set(R.entityId,Hi)',
      'LD(ar,Fs,R.entityId==="player"&&this.g628TapTurning?.()?c*1.55:c);this.modelYaw.set(R.entityId,Hi)')
patch('let s,lastLegs,legUndo,physicalPrevious;', '''let s,lastLegs,legUndo,physicalPrevious,pivotFrame,stationaryPose;
function turnPose(tap){
 const current=()=>legs.map(({foot})=>({position:Rn(foot),rotation:kp(foot)}));
 const pose=current();
 if(!tap?.turn){pivotFrame=undefined;stationaryPose=pose;return;}
 const angle=(tap.turn.to-tap.turn.from+3*Math.PI)%(2*Math.PI)-Math.PI;
 if(!pivotFrame){
  const root=Rn(n),from=stationaryPose??pose,rotation=new rt().setFromAxisAngle(Jg,angle);
  const to=from.map(p=>({position:p.position.clone().sub(root).applyQuaternion(rotation).add(root),
     rotation:rotation.clone().multiply(p.rotation)}));
  pivotFrame={from,to,support:tap.turn.support};
 }
 const moved=(n.rotation.y-tap.turn.from+3*Math.PI)%(2*Math.PI)-Math.PI;
 const progress=Math.abs(angle)>1e-5?Math.min(1,Math.abs(moved/angle)):1;
 const targets=pivotFeet(pivotFrame,progress).map((target,index)=>{
  const leg=legs[index],scale=leg.foot.getWorldScale(new k).x;
  const floor=n.matrixWorld.elements[13];
  const sole=Math.min(...leg.shoe.points.map(point=>point.clone().multiplyScalar(scale).applyQuaternion(target.rotation).y));
  target.position.y=Math.max(target.position.y,floor-sole);
  return{ankle:target.position,q:target.rotation};
 });
 legUndo=poseNodes.map(node=>[node.position.clone(),node.quaternion.clone()]);
 Q2(e.hips,legs,targets);
}''')
patch('stabilize(a,c,d&&!tapOwns);if(nB','stabilize(a,c,d&&!tapOwns);turnPose(d?n.userData.g628TapPose:undefined);if(nB')
patch('tickGroundBlend(f,t),A==null||A.restore()', '''tickGroundBlend(f,u==="player"&&this.instances.get(u)?.userData.g628TapPose?.owns?t*1.9:t),A==null||A.restore()''')
bundle = ('import{createStepDriver}from"./step-driver-628.mjs";\n'
          'import{pivotFeet}from"./pivot-pose-628.mjs";\n') + bundle
helper = Path(__file__).with_name("step-driver.mjs").read_bytes()
changes = {asset: bundle.encode(), "assets/step-driver-628.mjs": helper,
           "assets/pivot-pose-628.mjs": Path(__file__).with_name("pivot-pose.mjs").read_bytes()}
for data in changes.values():
    subprocess.run(["node","--input-type=module","--check"], input=data, check=True)

assert not out.exists()
subprocess.run(["cp","-cR",str(parent),str(out)],check=True)
for name,data in changes.items():
    target = out / name
    target.unlink(missing_ok=True)
    target.write_bytes(data)
    for entry in info.get("files", []):
        if entry["path"] == name:
            entry.update(bytes=len(data),sha256=sha(data))
digest = fingerprint(out)
metadata = out / "build-info.json"
metadata.unlink()
info.update(buildId=f"G628-TAP-R4-{digest[:16]}",fingerprint=digest,
            tapR4={"parent":EXPECTED,"changes":{k:sha(v) for k,v in changes.items()}})
metadata.write_text(json.dumps(info,indent=2,ensure_ascii=False)+"\n")
print(info["buildId"],digest)

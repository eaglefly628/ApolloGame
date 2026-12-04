import fs from 'node:fs';
const lateral=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
function summarize(segment){
  const {rows}=segment;
  const worst={};
  const tolerance=.012;
  const recoveries=Object.fromEntries(['start','stop','turn','run-walk'].map(mode=>[mode,rows.filter(r=>r.recovery?.mode===mode).length]));
  for(const [leg,side] of ['left','right'].entries()){
    for(const [point,label] of ['heel','forefoot'].entries()){
      for(const kind of ['flat','steady-flat','pivot']){
        const key=side+' '+label+' '+kind;
        const valid=r=>{
          const f=r.feet[leg];
          const h=f.edgeHeight[point];
          return f.authored&&h>=-.006&&h<=tolerance && (kind!=='pivot'?f.flat:!f.flat&&f.edge===point);
        };
        let count=0;
        let maximum;
        for(let i=0;i<rows.length;i++){
          if(!valid(rows[i]))continue;
          const first=rows[i],a=first.feet[leg].after[point];
          for(let j=i+1;j<rows.length;j++){
            const last=rows[j],ms=last.time-first.time;
            if(ms>200||last.time-rows[j-1].time>70||!valid(last))break;
            if(ms<90)continue;
            if(kind==='steady-flat'&&(first.clip!=='walk'||first.time-rows[0].time<420||Math.abs(Math.sin((last.yaw-first.yaw)/2))>.025))continue;
            const b=last.feet[leg].after[point];
            const mm=lateral(a,b)*1000;
            count++;
            if(!maximum||mm>maximum.mm)maximum={mm,ms,first:i,last:j,a,b,
              clips:[first.clip,last.clip],phase:[first.phase,last.phase],root:[first.root,last.root],
              yaw:[first.yaw,last.yaw],edgeHeight:[first.feet[leg].edgeHeight[point],last.feet[leg].edgeHeight[point]]};
          }
        }
        worst[key]={windows:count,maximum};
      }
    }
  }
  const clipCounts=Object.fromEntries(['idle','walk','run'].map(clip=>[clip,rows.filter(r=>r.clip===clip).length]));
  const speeds=[];
  const phaseDistanceError={walk:0,run:0};
  let runFlight=0,minHeight=0,limited=0;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],lo=Math.min(...b.feet.flatMap(f=>f.edgeHeight));
    minHeight=Math.min(minHeight,lo);
    if(b.clip==='run')runFlight=Math.max(runFlight,lo);
    limited+=b.feet.filter(f=>f.reachLimited).length+(b.recovery?.reach.filter(x=>!x).length??0);
    if(!a.accepted||!b.accepted||a.clip!==b.clip)continue;
    if(b.clip==='walk'||b.clip==='run'){
      const duration=b.clip==='walk'?1.4:.8333333134651184;
      const stride=b.clip==='walk'?.015369101474231043*60*duration:1.777065664841465;
      const cycle=((b.phase-a.phase+duration)%duration)/duration;
      const accepted=lateral(a.root,b.root);
      if(Number.isFinite(cycle)&&accepted<.18&&cycle<.35){
        phaseDistanceError[b.clip]=Math.max(phaseDistanceError[b.clip],Math.abs(stride*cycle-accepted));
      }
    }
    speeds.push({clip:b.clip,mps:Math.hypot(b.accepted[0]-a.accepted[0],b.accepted[1]-a.accepted[1])/((b.time-a.time)/1000)});
  }
  const speedByClip=Object.fromEntries(['idle','walk','run'].map(clip=>{
    const values=speeds.filter(s=>s.clip===clip).map(s=>s.mps).sort((a,b)=>a-b);
    return [clip,values[Math.floor(values.length/2)]??null];
  }));
  return {label:segment.label,frames:rows.length,start:segment.start,clipCounts,speedByClip,phaseDistanceError,minHeight,runFlight,limited,recoveries,worst};
}
const report=Object.fromEntries(['off','on'].filter(key=>fs.existsSync('evidence/'+key+'.json')).map(key=>{
  const {build,model,segments}=JSON.parse(fs.readFileSync('evidence/'+key+'.json'));
  return [key,{build,model,segments:segments.map(summarize)}];
}));
fs.writeFileSync('evidence/summary.json',JSON.stringify(report,null,2)+'\n');
for(const [name,r] of Object.entries(report)){
  console.log(name);
  for(const s of r.segments){
    const max=kind=>Math.round(Math.max(0,...Object.entries(s.worst).filter(([key])=>key.split(' ').at(-1)===kind).map(([,v])=>v.maximum?.mm??0)));
    console.log(s.label,'flat',max('flat'),'steady',max('steady-flat'),'pivot',max('pivot'),'reach',s.limited);
  }
}

import fs from 'node:fs';
const read=name=>JSON.parse(fs.readFileSync('evidence/'+name+'.json','utf8'));
const off=read('off'),on=read('on');
const eventFor=(segment,mode)=>{
  const {rows}=segment;
  if(mode==='run'||mode==='walk')return rows.findIndex((row,i)=>i>0&&row.clip===mode&&rows[i-1].clip!==mode);
  const axis=mode==='reverse'?0:2, sign=-1;
  return rows.findIndex((r,i)=>i>0&&(r.root[axis]-rows[i-1].root[axis])*sign>.008);
};
const phaseDistance=(a,b)=>{
  const duration=a.clip==='run'?.8333333134651184:a.clip==='walk'?1.4:null;
  if(!duration)return 0;
  const diff=Math.abs(a.phase-b.phase)%duration;
  return Math.min(diff,duration-diff);
};
const jobs=[
  ['前街 D 走转跑','run'],['前街 D 左侧支撑走转跑','run'],
  ['前街 D 跑转走','walk'],['前街 D 左侧支撑跑转走','walk'],
  ['前街 W 起停','start'],['前街 D 转 A','reverse'],
  ['前街右 Shift S 起停','run'],
];
function windows(segment,at,side,edge,kind,minMs,maxMs){
  const {rows}=segment;
  const contact=row=>{
    const foot=row.feet[side];
    const fixedHeight=foot.after[edge][1]-row.ground;
    const lower=foot.edgeHeight[edge];
    if(!foot.authored&&!foot.inherited)return false;
    if(fixedHeight<-.006||fixedHeight>.015||lower<-.006||lower>.012)return false;
    return kind==='flat'?foot.flat:!foot.flat&&foot.edge===edge;
  };
  const found=[];
  const origin=rows[at]?.time;
  if(origin===undefined)return found;
  for(let i=0;i<rows.length-1;i++){
    const begin=rows[i];
    if(begin.time<origin-110||begin.time>origin+135||!contact(begin))continue;
    for(let j=i+1;j<rows.length;j++){
      const end=rows[j],duration=end.time-begin.time;
      if(duration>maxMs||end.time>origin+235||end.time-rows[j-1].time>66||!contact(end))break;
      if(duration<minMs)continue;
      const a=begin.feet[side].after[edge],b=end.feet[side].after[edge];
      found.push({frames:[i,j],when:[begin.time-origin,end.time-origin],duration,
        clips:[begin.clip,end.clip],phase:[begin.phase,end.phase],root:[begin.root,end.root],
        xyz:[a,b],yMm:[1000*(a[1]-begin.ground),1000*(b[1]-end.ground)],
        mm:1000*Math.hypot(a[0]-b[0],a[2]-b[2])});
    }
  }
  return found;
}
function match(reference,actual){
  return actual.map(value=>{
    if(!value.clips.every((clip,i)=>clip===reference.clips[i]))return null;
    const timing=Math.abs(value.when[0]-reference.when[0])+Math.abs(value.when[1]-reference.when[1]);
    const errors=value.phase.map((phase,i)=>phaseDistance({phase,clip:value.clips[i]},{phase:reference.phase[i]}));
    if(timing>74||errors.some(x=>x>.057))return null;
    return {value,score:timing+1000*errors.reduce((a,b)=>a+b,0)};
  }).filter(Boolean).sort((a,b)=>a.score-b.score)[0]?.value;
}
const cases=jobs.map(([label,event])=>{
  const a=off.segments.find(x=>x.label===label),b=on.segments.find(x=>x.label===label);
  if(!a||!b)return {label,missing:'segment'};
  const ai=eventFor(a,event),bi=eventFor(b,event);
  const rows=[];
  for(const side of [0,1])for(const edge of [0,1])for(const kind of ['flat','pivot']){
    for(const [min,max] of [[90,200],[33,89]]){
      const before=windows(a,ai,side,edge,kind,min,max),after=windows(b,bi,side,edge,kind,min,max);
      const pairs=before.map(x=>[x,match(x,after)]).filter(x=>x[1]);
      const worstBefore=before.sort((x,y)=>y.mm-x.mm)[0]??null;
      const worstAfter=after.sort((x,y)=>y.mm-x.mm)[0]??null;
      const pairForWorstBefore=worstBefore?match(worstBefore,after)??null:null;
      const largestPairedResidual=pairs.sort((x,y)=>y[1].mm-x[1].mm)[0]??null;
      rows.push({side:side?'right':'left',edge:edge?'forefoot':'heel',kind,windowMs:[min,max],before:before.length,after:after.length,
        paired:pairs.length,worstBefore,pairForWorstBefore,worstAfter,largestPairedResidual});
    }
  }
  return {label,events:[ai,bi],rows};
});
fs.writeFileSync('evidence/paired.json',JSON.stringify({build:on.build,reference:off.build,matching:'side/edge/type, same clip endpoints, ±57 ms of clip phase, 74 ms aggregate event-relative timing',cases},null,2)+'\n');
for(const {label,events,rows} of cases){
  console.log(label,events,rows?.filter(r=>(r.worstBefore?.mm??0)>15||r.largestPairedResidual).map(r=>[
    r.side,r.edge,r.kind,r.windowMs[0],r.paired,
    Math.round(r.worstBefore?.mm??0),r.pairForWorstBefore?Math.round(r.pairForWorstBefore.mm):null,
    r.largestPairedResidual?.map(x=>Math.round(x.mm))
  ]));
}

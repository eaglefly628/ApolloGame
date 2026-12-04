import {readFileSync,writeFileSync} from 'node:fs';
const records=JSON.parse(readFileSync('evidence/browser.json'));
const report=records.map(({baseline,model,segments})=>({baseline,model,segments:segments.map(({label,samples})=>{
  const low=samples.map(s=>Math.min(...s.feet.map(f=>f[1]))*1000);
  let slide=null;
  // Shoe bounds center displacement in continuous near-floor intervals at a single clip.
  for(let i=0;i<samples.length;i++)for(let foot=0;foot<2;foot++){
    const origin=samples[i],point=origin.feet[foot];
    if(Math.abs(point[1])>.006)continue;
    for(let j=i+1;j<samples.length;j++){
      const current=samples[j],to=current.feet[foot],dt=current.time-origin.time;
      if(dt>125||Math.abs(to[1])>.006||current.clip!==origin.clip)break;
      if(dt>=90)slide=Math.max(slide??0,Math.hypot(to[0]-point[0],to[2]-point[2])*1000);
    }
  }
  const round=x=>Math.round(x*10)/10;
  return {label,frames:samples.length,minSoleMm:round(Math.min(...low)),maxLowSoleMm:round(Math.max(...low)),
    nearFloorShoeCenterDisplacementMm:slide===null?null:round(slide)};
})}));
writeFileSync('evidence/summary.json',JSON.stringify(report,null,2)+'\n');
console.table(report[0].segments);

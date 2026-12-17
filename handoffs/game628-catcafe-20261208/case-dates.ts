import type {Command,LifeState} from './cart/logic.js';
import {CASE_TIMES,defaultCase} from './case-types.js';
// Host-side projection only: Intl/real time never enters cart simulation.
export function projectCaseDates(s:LifeState,c:Command):Record<string,string>{
 const story=s.causal??defaultCase(s),start=(s.townDay-1)*1440+s.minute;
 const offline=c.kind==='offline',rate=offline?60/s.config.values.clock.offlineTownSecondsPerRealSecond:s.config.values.clock.activeTownMinutePerRealSeconds;
 const format=new Intl.DateTimeFormat('sv-SE',{timeZone:s.config.values.clock.prototypeTimeZone});
 return Object.fromEntries(Object.values(CASE_TIMES).map(minute=>{
  const due=(story.day-1)*1440+minute;
  const host=c.kind==='sleep'?(c.hostNow??s.hostTime):s.hostTime+(due-start)*rate*1000-(offline?s.clockCarry*1000/s.config.values.clock.offlineTownSecondsPerRealSecond:0);
  return [String(due),format.format(host)];
 }));
}

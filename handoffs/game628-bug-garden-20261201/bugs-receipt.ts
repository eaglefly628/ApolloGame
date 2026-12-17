import config from './bugs-config.json';
import type {CaptureReceipt} from './bugs-contract.js';
export function validateReceipt(value:unknown):asserts value is CaptureReceipt {
 const fail=():never=>{throw Error('捕虫回执无效：协议、虫种、地点或唯一号不匹配。');};
 if(!value||typeof value!=='object'||Array.isArray(value))fail();const r=value as CaptureReceipt;
 if(Object.keys(r).sort().join(',')!=='capturedTick,day,id,itemKind,protocol,siteId,spawnId,speciesId')fail();
 const safe=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9:_.-]{0,169}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
 const species=config.species.find(s=>s.id===r.speciesId);
 if(r.protocol!=='game628.bug-rework.capture.v1'||!safe(r.id)||!safe(r.spawnId)||r.id!==r.spawnId+':net'||!r.spawnId.startsWith('bug-rework:')||!species||species.itemKind!==r.itemKind||species.siteId!==r.siteId||!Number.isSafeInteger(r.day)||r.day<1||!Number.isSafeInteger(r.capturedTick)||r.capturedTick<1)fail();
}
export function receiptFingerprint(r:CaptureReceipt){validateReceipt(r);return JSON.stringify([r.protocol,r.id,r.speciesId,r.itemKind,r.siteId,r.spawnId,r.capturedTick,r.day]);}

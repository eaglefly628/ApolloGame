import type {Fact,Knowledge,LifeState,Posting} from './cart/logic.js';
export interface CaseData {orderId:string;topic:'bicycle-noise'|'wholemeal';claim:string;certainty:'observed'|'reported'|'guess';evidence:string[];corrects?:string}
export interface BikeState {accepted:boolean;wheelChecked:boolean;brakeExcluded:boolean;fenderChecked:boolean;offset:number;spinVerified:boolean;roadVerified:boolean;paid:boolean;doneBy:'none'|'npc'|'player'}
export interface CausalState {version:1|2;day:number;orderId:string;relayRequested:boolean;reserved:boolean;delivered:boolean;completed:string[];promise:{id:string;status:'pending'|'fulfilled';createdBy:string;eventId:string}|null;bike:BikeState}
/** Town-day appointments, shared by cart, date projection and host routes. */
export const CASE_TIMES=Object.freeze({reserve:425,coffee:735,diagnose:775,repair:785,pickup:798,pickupClose:810} as const);
export interface CasePorts {
 emit(id:string,kind:string,text:string,participants:string[],data:CaseData):Fact;
 learn(owner:string,event:Fact,facts:string[],source:Knowledge['source'],from?:string,corrects?:string):void;
 transact(id:string,reason:string,postings:Posting[],fingerprint:string):void;
 contact(from:string,to:string,id:string):void;
}
export const emptyBike=():BikeState=>({accepted:false,wheelChecked:false,brakeExcluded:false,fenderChecked:false,offset:0,spinVerified:false,roadVerified:false,paid:false,doneBy:'none'});
export function defaultCase(s:LifeState):CausalState {
 const day=s.townDay>1?s.townDay+1:2;
 return {version:2,day,orderId:`${s.saveId}:zhou-bike:day${day}`,relayRequested:false,reserved:false,delivered:false,completed:[],promise:null,bike:emptyBike()};
}

export function causal(s:LifeState):CausalState {return s.causal??=defaultCase(s);}

/** Call only on a command draft: change future appointments, never past facts. */
export function upgradeCase(s:LifeState):CausalState {
 const current=causal(s);
 if(current.version===1)current.version=2;
 return current;
}

import type {Fact,Knowledge,Posting,Stamp} from './cart/logic.js';
import type {CaseData} from './case-types.js';
export interface CafeQuote {wage:number;animalCareXp:number;quietMinutes:number}
export interface CafeLease {day:number;absoluteMinute:number;nonce:string}
export interface CafeCompletion {nonce:string;startedAbsoluteMinute:number;stamp:Stamp}
export interface CafeShift {id:string;day:number;stage:'accepted'|'observing'|'ready'|'paid';quote:CafeQuote;beginLease:CafeLease|null;completion:CafeCompletion|null;careEventId:string|null;usedNonces:string[]}
export interface AnimalCareMemory {eventId:string;stamp:Stamp;cue:'calm-familiar-presence'}
export interface CafeState {version:1;shifts:Record<string,CafeShift>;animalMemories:Record<string,AnimalCareMemory[]>}
export interface CafeFactData extends CafeQuote {version:1;shiftId:string;animalId:'animal-wapian';kind:'quiet-care';completion:CafeCompletion}
export interface CafeView extends CafeQuote {shiftId:string;day:number;stage:'available'|CafeShift['stage'];beginLease:CafeLease|null;pendingReady:string[]}
export interface CafePorts {emit(id:string,kind:string,text:string,participants:string[],data?:CaseData,cafeData?:CafeFactData):Fact;learn(owner:string,event:Fact,facts:string[],source:Knowledge['source'],from?:string,corrects?:string):void;transact(id:string,reason:string,postings:Posting[],fingerprint:string):void}
export interface CafeRecall {mira:{ownerId:'resident-05';entries:{eventId:string;text:string;learned:Stamp}[]};animal:{id:'animal-wapian';entries:AnimalCareMemory[];recognizesPlayer:boolean}}

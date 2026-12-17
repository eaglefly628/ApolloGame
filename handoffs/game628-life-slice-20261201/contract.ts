export interface LifeAction {id:string;label:string;arg?:string;primary?:boolean;disabled?:boolean}
export interface LifeView {
 buildId:string;realDate:string;townDay:number;time:string;era:string;wallet:string;bank:string;notice:string;
 context:string;stage:string;speaker:string;dialogue:string;actions:LifeAction[];
 personality:string;body:string;bagSummary:string;items:{kind:string;name:string;count:number;note:string;actions:LifeAction[]}[];
 memories:string[];ledger:string[];settingsNote:string;saveStatus:string;
}
export type LifePanelTab='work'|'bag'|'memory'|'wallet'|'test';

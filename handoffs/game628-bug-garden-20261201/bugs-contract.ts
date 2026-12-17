export type BugOwner='bugcatch'|'fishing'|'interaction'|'menu';
export type BugAction='equip'|'swing'|'retry'|'release';
export type BugPhase='fly'|'perch'|'still'|'alert'|'flee'|'held'|'stored'|'hidden';
export interface BugPose {x:number;z:number;y:number;fx:number;fz:number;speed:number}
export interface BugFrame {day:number;minute:number;owner:BugOwner;pose:BugPose;stance?:'walk'|'run'|'sneak';crouching?:boolean}
export interface CaptureReceipt {protocol:'game628.bug-rework.capture.v1';id:string;speciesId:'flower-butterfly'|'trunk-beetle';itemKind:'insect-butterfly'|'insect-treebug';siteId:'park-flowerbed-303'|'park-tree-307';spawnId:string;capturedTick:number;day:number}
export type DeliveryStatus='none'|'pending'|'full'|'failed'|'stored';
export interface BugBagReceipt {status:'stored'|'duplicate'|'full'|'failed'|'rejected';message:string}
export interface BugView {
 tick:number;equipped:boolean;crouching:boolean;stance:'walk'|'run'|'sneak';owner:BugOwner;player:BugPose;
 swing:{tick:number;duration:number;impactTick:number;number:number;outcome:'pending'|'caught'|'empty';speciesId?:string};
 bugs:{id:string;species:'butterfly'|'beetle';name:string;siteId:string;phase:BugPhase;phaseTick:number;x:number;z:number;y:number;stress:number;progress:number;catchable:boolean}[];
 held:CaptureReceipt|null;delivery:DeliveryStatus;notice:string;
 lastEvent:{sequence:number;kind:'none'|'equip'|'swing'|'alert'|'flee'|'capture'|'empty'|'stored'|'release';speciesId?:string};
 bag:{used:number;capacity:number;items:{kind:string;name:string;count:number}[]};saveStatus:string;
}

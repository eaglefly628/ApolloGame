import { apolloBrocade, mountUI, validateLayoutNode, type LayoutNode } from '../../src/ui/components/index.js';
import { HomeRoom } from './home-room.mjs';
import skin from '../game628-bakery-art-match-20261213/dist/G628-BAKERY-BREAKFAST-6d078c861e9a55b2/assets/town-CrimOt-P.css?raw';

const style = document.createElement('style');
style.textContent=skin;
document.head.append(style);
const room=new HomeRoom();
room.active=true;
room.id='table';
room.notice='可放置';
const make=(id:string,label:string,action:string,disabled:boolean):LayoutNode=>({
  id,type:'Button',props:{label,action,disabled,shape:'pill',kind:'primary'},
});
const ui:LayoutNode={id:'footer',type:'Panel',props:{},layout:{direction:'row',gap:7,padding:12},
  children:room.panel(make)};
const issues=validateLayoutNode(ui);
if(issues.length)throw new Error(JSON.stringify(issues));
mountUI(document.getElementById('root')!,ui,{}, {...apolloBrocade,text:'#33251c',sub:'#684c37',dim:'#71523c',jade:'#913c29',jadeLine:'#a54c32'});

// Overlay these tokens on the existing STARTER_THEME passed to mountUI.
export const fPaper = Object.freeze({
  warm:'#fff2d9',paper:'#fff7e8',panel:'#f7e4c2',pressed:'#e6c89e',
  page:'#f4dfb8',plum:'#432b41',sub:'#624658',muted:'#745568',
  border:'#9d745f',gold:'#b68037',selected:'#346452',selectedWash:'#d9e9d5',
  selectedLine:'#315b4d',alert:'#8a442d',alertWash:'#fae7c0',danger:'#963f36',
  action:'#a9483d',onAction:'#fff7e8',focus:'#634398',icon:'#5e334c',
});
const grain='radial-gradient(ellipse at 30% 60%, rgba(121,75,44,.048) 0 .7px, transparent 1.2px) 0 0 / 6px 8px, radial-gradient(ellipse at 70% 40%, rgba(255,255,255,.33) 0 1px, transparent 1.5px) 1px 2px / 7px 9px';
export function createFTheme(starterTheme){
 const p=fPaper;
 return {...starterTheme,bg0:p.paper,bg1:p.warm,bg2:p.panel,bg3:p.pressed,pageBg:p.page,
  line:p.border,text:p.plum,sub:p.sub,dim:p.muted,ink:p.plum,jade:p.selected,
  jadeWash:p.selectedWash,jadeLine:p.selectedLine,gold:p.gold,ok:p.selected,okWash:p.selectedWash,
  warn:p.alert,warnWash:p.alertWash,danger:p.danger,inputBg:p.paper,panelTexture:grain};
}
export const fIcon = Object.freeze({
  grid:24,stroke:1.75,corner:3,minTouchTarget:44,strokeColor:fPaper.icon,
  focusStroke:2,focusOffset:2,focusColor:fPaper.focus,
  selectedFill:fPaper.selectedWash,selectedStroke:fPaper.selectedLine,
});

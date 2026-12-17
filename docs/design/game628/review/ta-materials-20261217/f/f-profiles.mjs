// Color values in the presets are display sRGB; render uniforms are linear.
export const families = Object.freeze({
  plaster:{scale:5.2, grain:.123, hue:[1.10,1.01,1.06], rough:.87, edge:.20, shadow:.33, ink:'#9871aa'},
  brick:{scale:6.5, grain:.093, hue:[1.12,.99,.96], rough:.81, edge:.19, shadow:.30, ink:'#945978'},
  stone:{scale:5.9, grain:.077, hue:[1.06,1.01,1.01], rough:.82, edge:.17, shadow:.31, ink:'#7e659a'},
  wood:{scale:5.5, grain:.078, hue:[1.13,1.035,.96], rough:.68, edge:.21, shadow:.24, ink:'#82576c'},
  cloth:{scale:7.3, grain:.071, hue:[1.09,1.035,.98], rough:.87, edge:.14, shadow:.24, ink:'#9b789e'},
  foliage:{scale:5.6, grain:.064, hue:[1.12,1.038,.91], rough:.83, edge:.15, shadow:.19, ink:'#5a6762'},
  crust:{scale:9.5, grain:.069, hue:[1.11,1.035,.94], rough:.76, edge:.13, shadow:.14, ink:'#9b674d'},
  ceramic:{scale:6, grain:.027, hue:[1.045,1.01,1.025], rough:.54, edge:.12, shadow:.15, ink:'#827a97'}
});

const materials=[
  ['wood',/wood|oak|walnut|pine|timber|willow|bark|joinery|shutter|end grain|cut cane|standing grain/],
  ['brick',/brick|terracotta|redtile|roof|clay tile|clay nose/],
  ['cloth',/canvas|cloth|linen|cotton|textile|awning|selvage|curtain|fabric|rug/],
  ['plaster',/plaster|limewash|stucco|dusty ochre|claycream|cream$/],
  ['stone',/sandstone|limestone|paver|paving|sidewalk|flagstone|stone|sand$/],
  ['foliage',/leaf|leaves|foliage|petal|flower|fern|vine/],
  ['crust',/bread|crumb|crust|loaf/],
  ['ceramic',/ceramic|glazemid|glazewarm|porcelain|clay|terra$/]
];
const assetScope=/bakery|florist|porch|cottage|house|stationer|merchant|tailor|frame-workshop|tea-pantry|ceramics|noodles|grocer|catcafe|repair|notions|home|tree|bench|planter|brick|pergola|courtyard|vine|stool|potted|market-crate|rail/;
const protectedName=/sky|cloud|horizon|ridge|mountain|range|glass|reflect|mirror|sign|blackboard|chalk|text|price|label|price.tag|paper|poster|painting|portrait|screen|canvas-ui|bulb|glow|light.cookie|sun.receiv|interface|highlight|outline|shadow|slot|decal|skin|face|eye|lash|lip|hair|avatar|resident|player|npc|crowd|driver|traveler|morning-baker/;
const primitiveFamilies=[
  ['plaster',/^r4-(back-(left|right|head|under)|left-wall|right-wall)$|^(bakery|shop).*(wall|plaster)$/],
  ['stone',/^(r2|r3|r4)-(paver|pavement|sidewalk|setts|flagstone)/],
  ['wood',/^r4-home-floor$/]
];

export function surfaceFamily({entity='',key='',node='',name='',hint}) {
  const id=entity.toLowerCase(),asset=key.toLowerCase(), mesh=node.toLowerCase(), material=name.toLowerCase();
  if ([id,asset,mesh,material].some(value=>protectedName.test(value))) return null;
  if (hint && Object.hasOwn(families,hint)) return hint;
  if (!asset) return primitiveFamilies.find(([,match])=>match.test(id))?.[0]??null;
  if (!assetScope.test(asset)) return null;
  if (asset==='bakery-main' && material==='interior') return null;
  return materials.find(([,match])=>match.test(material))?.[0]??null;
}

export function hullProfile(key,name) {
  if (key==='k-bakery-window-bread-tray-v2r2' && name==='K_honeywood_tray') return {ink:'#906653',width:.70,opacity:.59};
  if (key==='k-home-round-wood-stool' && name==='v5_warm_oak') return {ink:'#80575e',width:.67,opacity:.52};
  return null;
}

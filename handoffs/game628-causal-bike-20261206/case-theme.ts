import type {UITheme} from '../../src/ui/components/types.js';
import {apolloBrocade} from '../../src/ui/components/apollo-kit.js';
/** R4 title palette on the existing Brocade house: preserve surfaces, textures and control styling. */
export const CASE_THEME:UITheme={...apolloBrocade,text:'#33251c',sub:'#684c37',dim:'#71523c',jade:'#913c29',jadeLine:'#a54c32'};

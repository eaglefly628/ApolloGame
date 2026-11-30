import type {Mesh, Object3D} from 'three';
import {AppearancePresentation} from './appearance-presentation.js';
import {decodeAvatar} from './avatar-handoff.js';

export const avatarModelPrefix = 'street-player-performances-martial.';
export function paintStreetAvatar(entity:string,key:string,model:Object3D):void {
  if(entity!=='player'||!key.startsWith(avatarModelPrefix+'v2.'))return;
  const {body,look}=decodeAvatar(key.slice(avatarModelPrefix.length));
  const appearance=new AppearancePresentation();
  appearance.setLook(look);
  appearance.paint('avatar-'+body,model);
  const own=new URLSearchParams(location.search);
  if(own.get('avatar-probe')==='1'){
    const meshes:string[]=[];
    model.traverse(node=>{if((node as Mesh).isMesh&&node.visible)meshes.push(node.name);});
    window.dispatchEvent(new CustomEvent('game628:street-avatar',{detail:{key,body,look,meshes}}));
  }
}

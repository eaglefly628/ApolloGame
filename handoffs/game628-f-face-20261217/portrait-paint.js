// Inserted only at the end of AppearancePresentation.paint's mesh callback.
function portrait(node,look,iris,brushing,part,hair) {
  const name=node.name,geo=node.geometry;
  if(name==='portrait-parting'){
    node.visible=look.hair===32 && !brushing;
    node.castShadow=false;
    node.receiveShadow=false;
    node.material.color.set(hair);
    return;
  }
  if(look.hair===32 && !brushing && /^(hair-crown|fringe-\d+)$/.test(name)) node.visible=false;
  if(!node.visible)return;
  if(/^(hair-crown|fringe-)/.test(name))node.castShadow=false;
  if(part==='eyes' && geo.hasAttribute('_iris1')){
    // The two actors may share a loader cache. Replace only this mesh's local color binding.
    if(!node.userData.portraitPalette){
      const copy=geo.clone();
      node.material=node.material.clone();
      node.userData.portraitPalette=['color','_iris1','_iris2','_iris3'].map(k=>copy.getAttribute(k));
      node.geometry=copy;
    }
    node.geometry.setAttribute('color',node.userData.portraitPalette[iris]);
    node.material.color.setRGB(1,1,1);
    node.receiveShadow=false;
    if(name.startsWith('look-feature-eyes-') && look.headShape<8)node.position.z-=1.14;
    if(look.eyes===3)node.scale.y*=1.18;
  }
  if(part==='brows'){
    if(name.startsWith('look-feature-brows-')&&look.headShape<8)node.position.z-=1.97;
    if(!node.userData.portraitBrow){
      node.material=node.material.clone();
      node.userData.portraitBrow=true;
    }
    node.material.color.multiplyScalar(.44);
  }
}

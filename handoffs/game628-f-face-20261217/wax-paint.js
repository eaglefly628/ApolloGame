// Uses the existing MeshStandardMaterial and its light pass. Texture coordinates are
// local to each mesh, so marks move with the model and do not follow the camera.
function paintWaxMesh(mesh, config) {
  if (!mesh.visible || Array.isArray(mesh.material) || !mesh.material?.isMeshStandardMaterial) return;
  const name = mesh.name;
  // Tiny frames and facial features self-shadow at nearly the same depth.
  // Keep their modeled relief and direct shading while reserving shadows for the body.
  if (/^(head$|ear-|face-|look-feature-|look-glasses-)/.test(name)) mesh.receiveShadow = false;
  if (/^look-glasses-/.test(name)) mesh.castShadow = false;
  const fillFace = () => {
    if (name !== 'head') return;
    const material = mesh.material;
    const color = material.color;
    const luma = .2126 * color.r + .7152 * color.g + .0722 * color.b;
    material.emissive.copy(color);
    material.emissiveIntensity = .055 + .15 * Math.max(0, 1 - luma * 4);
  };
  let category;
  if (/^(head$|ear-(?!inner)|.*-(forearm|wrist|hand|arm-upper)$)/.test(name)) category = 0;
  else if (/^(portrait-parting|hair-crown|back-hair|fringe-|side-hair-|hair-extra-)/.test(name)) category = 1;
  else if (/^(shirt-body|apron-front|.*-sleeve|cap-)/.test(name)) category = 2;
  else if (/^(trouser-seat|.*-(thigh|calf|knee)$)/.test(name)) category = 3;
  else if (/^(apron-pocket|.*-(shoe|sole|lace-\d+)$)/.test(name)) category = 4;
  else return;

  if (mesh.userData.fWaxMaterial) { fillFace(); return; }
  const material = mesh.material.clone();
  mesh.material = material;
  mesh.userData.fWaxMaterial = true;
  fillFace();
  material.roughness = .88;
  material.metalness = 0;
  mesh.geometry.computeBoundingBox();
  const {min,max} = mesh.geometry.boundingBox;
  const interval = max.clone().sub(min);
  const ink = material.color.clone().set(config.ink[category]);
  const grain = config.wax[category];
  const rim = config.rim[category];
  material.customProgramCacheKey = () => 'g628-f-wax-v1';
  material.onBeforeCompile = shader => {
    shader.uniforms.fWaxInk = {value: ink};
    shader.uniforms.fWaxRim = {value: rim};
    shader.uniforms.fWaxGrain = {value: grain};
    shader.uniforms.fWaxMin = {value: min};
    shader.uniforms.fWaxExtent = {value: interval};
    shader.vertexShader = 'varying vec3 fWaxPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfWaxPoint = position;');
    shader.fragmentShader = `
      varying vec3 fWaxPoint;
      uniform vec3 fWaxInk, fWaxMin, fWaxExtent;
      uniform float fWaxRim, fWaxGrain;
      float fWaxHash(vec3 q) {
        q = fract(q * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 paper = (fWaxPoint - fWaxMin) / max(fWaxExtent, vec3(0.0001));
        vec3 mark = vec3(paper.x * 28. + paper.y * 11., paper.y * 154., paper.z * 81.);
        float attenuation = 1. - smoothstep(.5, 1.7, length(fwidth(mark)));
        float fiber = fWaxHash(floor(mark)) - .5;
        float swath = sin((paper.x * .57 + paper.y * .34 + paper.z * .68) * 81.);
        diffuseColor.rgb *= 1. + fWaxGrain * (fiber * attenuation + .42 * swath);
      `)
      .replace('#include <opaque_fragment>', `
        float fWaxFacing = abs(dot(normal, normalize(vViewPosition)));
        float fWaxRimFade = 1. - smoothstep(.022, .165, fWaxFacing);
        outgoingLight = mix(outgoingLight, fWaxInk, fWaxRimFade * fWaxRim);
        #include <opaque_fragment>
      `);
  };
}

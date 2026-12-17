// Local coordinates in the two fixed GLBs. The town clock controls both projections.
const vertexHeader = 'varying vec3 roomLocal;\n';
const fragmentHeader = vertexHeader + `
uniform float roomDay;
float softBox(vec2 uv, vec2 radius, float softness) {
    vec2 d = abs(uv) - radius;
    return 1.0 - smoothstep(-softness, softness, max(d.x,d.y));
}
float casement(vec2 p) {
    vec2 a = abs(p);
    float canopy = sin(20.*p.x + 9.*p.y) + sin(23.*p.y-18.*p.x)
        + .55*sin(35.*p.x+37.*p.y);
    float leaves = smoothstep(-.32,.84,canopy+1.-1.9*length(p));
    return (.35+.65*leaves)*softBox(p,vec2(.57,.55),.095)
        * smoothstep(.009,.062,a.x) * smoothstep(.012,.055,a.y);
}
`;

const bathroom = `
vec3 pRoom = roomLocal;
vec2 floorCoord = pRoom.xz;
float bathFloor = 1.0 - smoothstep(.012,.08,pRoom.y);
float footShade = softBox(floorCoord-vec2(1.,.72),vec2(.82,.54),.22)
   + softBox(floorCoord-vec2(.43,3.76),vec2(.46,.29),.17)
   + softBox(floorCoord-vec2(2.27,2.03),vec2(.32,.54),.19);
float edgeShade = min(min(pRoom.x,2.6-pRoom.x),pRoom.z);
outgoingLight *= 1.0-bathFloor*min(.67,.48*footShade+.29*(1.-smoothstep(.0,.28,edgeShade)));
float frosted = softBox(vec2(pRoom.x-1.,pRoom.y-1.76),vec2(.486),.008)
    * (1.-smoothstep(.119,.127,pRoom.z)) * smoothstep(.108,.115,pRoom.z);
float grain = fract(sin(dot(floorCoord.xy + vec2(0.,pRoom.y),vec2(45.19,89.63)))*8932.17);
outgoingLight += frosted * roomDay * vec3(1.2,.87,.45) * (.14+.45*grain);
float wallSun = casement(vec2((pRoom.z-2.09)*.77, (pRoom.y-1.86)+.52*(pRoom.z-2.09)))
   * (1.-smoothstep(.04,.07,pRoom.x));
float tileSun = casement(vec2(pRoom.x-1.42-.38*(pRoom.z-3.65),(pRoom.z-3.65)*.68))*bathFloor;
float tubSun = softBox(vec2(pRoom.x-.72-.56*pRoom.z,pRoom.z-.79),vec2(.23,.53),.1)
   * smoothstep(.38,.78,pRoom.y)*(1.-smoothstep(.83,1.2,pRoom.y));
float lightAmount = (wallSun*1.18 + tileSun*.65 + tubSun*.58)*roomDay;
outgoingLight += (diffuseColor.rgb+.14)*vec3(1.,.59,.21)*lightAmount;
`;
const bedroom = `
vec3 pRoom = roomLocal;
float h = pRoom.y;
float crease = 1.-smoothstep(.0,.18,h);
outgoingLight *= 1.-.37*crease;
float band = softBox(vec2(pRoom.x-.36*pRoom.z+.43,pRoom.z+.23),vec2(.25,.37),.086);
float thread = sin(pRoom.x*420.)*sin((pRoom.z+h)*430.);
float textile = smoothstep(.36,.5,h)*(1.-smoothstep(.83,.92,abs(pRoom.x)));
outgoingLight *= 1.+thread*.047*textile;
outgoingLight += diffuseColor.rgb*vec3(.87,.48,.14)*roomDay*band*textile;
`;

const installed = new WeakSet();
const daylight = {value:1};
export function updateReceivers(renderer, level) {
  daylight.value = 1 - level;
  for (const name of ['bath','pine-bed']) {
    const root = renderer.models?.instances.get('home-suite-'+name);
    if (!root || installed.has(root)) continue;
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const mat of [mesh.material].flat()) {
        if (!mat || installed.has(mat)) continue;
        const previous = mat.onBeforeCompile;
        const key = mat.customProgramCacheKey();
        mat.customProgramCacheKey = () => key + '-suite-' + name;
        mat.onBeforeCompile = function(shader, context) {
          previous.call(this, shader, context);
          shader.uniforms.roomDay = daylight;
          shader.vertexShader = vertexHeader + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\nroomLocal=position;');
          shader.fragmentShader = fragmentHeader + shader.fragmentShader.replace(
            '#include <opaque_fragment>', (name==='bath'?bathroom:bedroom)+'\n#include <opaque_fragment>');
        };
        mat.needsUpdate=true;
        installed.add(mat);
      }
    });
    installed.add(root);
  }
}

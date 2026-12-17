// Animation targets for the stationary two-contact turn. The first contact
// stays put until the free foot lands, then it releases for the second part.
export function pivotFeet(frame, progress) {
  const clamp = value => Math.min(1,Math.max(0,value));
  const easing = u => u*u*(3-2*u);
  return frame.from.map((start,index)=>{
    const first = index !== frame.support;
    const t = clamp(first ? progress/.52 : (progress-.52)/.48);
    const u = easing(t);
    const end = frame.to[index];
    const position = start.position.clone().lerp(end.position,u);
    position.y += .085*Math.sin(Math.PI*t);
    return {position,rotation:start.rotation.clone().slerp(end.rotation,u)};
  });
}

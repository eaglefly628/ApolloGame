const smooth = t => t*t*(3-2*t);

// Two quarter circles with opposite gear and steering return to the original axis.
export function planAlignedTurn(origin, radius, wheelbase, clearance) {
  const {x,y,heading} = origin;
  const forwardX = Math.sin(heading), forwardY = Math.cos(heading);
  const steer = Math.atan(wheelbase/radius);
  const steps = 72;
  let best = null;
  for (const gear of [1,-1]) for (const side of [1,-1]) {
    const points = [];
    let space = Infinity;
    for (let leg=0; leg<2; leg++) {
      const startHeading = heading+leg*side*Math.PI/2;
      const start = points.at(-1) ?? origin;
      const travel = leg===0 ? gear : -gear;
      for (let i=1; i<=steps; i++) {
        const angle = startHeading+side*Math.PI/2*smooth(i/steps);
        const p = {
          x:start.x+side*travel*radius*(Math.cos(startHeading)-Math.cos(angle)),
          y:start.y+side*travel*radius*(Math.sin(angle)-Math.sin(startHeading)),
          heading:angle, steer:side*travel*steer,
        };
        if (leg===1 && i===steps) {
          p.x = x+gear*2*radius*forwardX;
          p.y = y+gear*2*radius*forwardY;
          p.heading = heading+side*Math.PI;
        }
        points.push(p);
        space = Math.min(space,clearance(p));
      }
    }
    if (space >= 0 && (!best || space > best.space + .0001)) best = {points,space,side,gear};
  }
  return best;
}

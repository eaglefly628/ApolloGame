// World-space door lanes use the existing home/street save transitions.
const rearStreet = { x: 49, z: -14.49 };
const frontDoor = { x: 49, z: -59.64 };
const yardDoor = { x: 52.92, z: -61.64 };
const align = 0.34;
const settleSeconds = 0.12;
const yardView = { pivotX: 55.43, pivotY: .68, pivotZ: -62.13,
  yaw: .12, pitch: .55, distance: 7.25, fov: 44 };

function frontAction(place, player, move) {
  const home = place === 'home';
  const door = home ? frontDoor : rearStreet;
  if (Math.abs(player.x - door.x) > align) return null;
  const toward = home ? move.dy : -move.dy;
  if (toward < .32 || toward < Math.abs(move.dx) * 1.15) return null;
  if (home && player.y >= -59.90 && player.y <= -59.37) return 'leave-home';
  if (place === 'street' && player.y >= -14.92 && player.y <= -14.23) return 'enter-home';
  return null;
}

function smooth(from, to, value) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export class HomeNavigation {
  move = { dx: 0, dy: 0 };
  action = null;
  held = 0;
  pending = false;
  cooldown = 0;
  events = [];
  rejected = null;

  step(place, player, suspended, dt, activate) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const direction = suspended ? null : frontAction(place, player, this.move);
    if (!suspended && direction !== this.rejected) this.rejected = null;
    const action = this.pending || this.cooldown > 0 || direction === this.rejected
      ? null : direction;
    if (action !== this.action) {
      this.action = action;
      this.held = 0;
    }
    if (!action) return;
    this.held += dt;
    if (this.held < settleSeconds) return;
    this.pending = true;
    this.held = 0;
    const finish = accepted => {
      this.pending = false;
      this.cooldown = accepted ? .36 : .8;
      this.rejected = accepted ? null : action;
      this.events.push({ action, result: accepted ? 'finished' : 'rejected' });
      if (this.events.length > 16) this.events.shift();
    };
    Promise.resolve().then(() => activate(action)).then(finish, () => finish(false));
  }

  camera(camera, indoor, player, decorating, placementView) {
    if (!indoor) return;
    if (decorating) {
      Object.assign(camera, { ...placementView, distance: 5.8, pitch: .48, fov: 43 });
      return;
    }
    // Take the camera with the player on both sides of the real doorway.
    // Position-driven blending also works when stopping or reversing at the seam.
    Object.assign(camera, {
      pivotX: 50.28, pivotY: .68, pivotZ: -61.65,
      distance: 7.35, yaw: -.10, pitch: .56, fov: 43
    });
    const towardYard = smooth(51.35, 54.3, player.x);
    for (const [field, goal] of Object.entries(yardView)) {
      camera[field] += (goal - camera[field]) * towardYard;
    }
  }

  hint(place, player) {
    const streetOffset = player.x - rearStreet.x;
    if (place === 'street' && Math.abs(streetOffset) < .7 &&
        Math.abs(player.y - rearStreet.z) < .9) {
      if (Math.abs(streetOffset) < align) return '向上走 · 回小屋';
      return streetOffset > 0 ? '向左对准门口' : '向右对准门口';
    }
    if (place !== 'home') return '';
    if (Math.abs(player.y - yardDoor.z) < .39 && player.x > 51.3 && player.x < 54.4) {
      return player.x < yardDoor.x ? '向右走 · 进后院' : '向左走 · 回小屋';
    }
    if (Math.abs(player.x - frontDoor.x) < align && player.y > -61.58) return '向下走 · 去后街';
    return '';
  }
}

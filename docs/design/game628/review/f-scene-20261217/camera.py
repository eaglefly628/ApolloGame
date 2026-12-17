"""Preserve the signed-off indoor camera and hide street depth cards during the visit."""
import json
ROOM = 'else ne.room?Object.assign(oe,rx):Object.assign(oe,{mode:"orbit",fov:40,'
STREET = 'frameStreetTravel(oe,!xt&&!ne.room&&!Et&&oe.mode==="orbit",'

def transform(source, camera):
    if source.count(ROOM) != 1 or source.count(STREET) != 1:
        raise ValueError('Recheck bakery and street camera ownership before rebasing')
    data = json.dumps(camera, separators=(',', ':'), allow_nan=False)
    init = 'const an=new B3(te,dt,P),'
    tick = 'an.update(Qe,Ge,ae,dn==null?void 0:dn.x);'
    if source.count(init) != 1 or source.count(tick) != 1:
        raise ValueError('Recheck active block streaming before rebasing')
    setup = '''
    const bakeryBackgrounds = ["g628-rear-horizon", "bakery-gap-depth-silhouette"];
    const hiddenByBakery = new Set();
    '''
    visibility = '''
    // Street depth cards occupy the sightline between the camera and the indoor set.
    if (ne.room || hiddenByBakery.size) {
      for (const key of bakeryBackgrounds) {
        const id = "town-block-02/" + key;
        if (te.getComponent(id, "Model3D")?.modelKey !== key) {
          hiddenByBakery.delete(id);
          continue;
        }
        if (ne.room) {
          if (!te.getComponent(id, "Visibility")) {
            te.addComponent(id, {type: "Visibility", visible: false});
            hiddenByBakery.add(id);
          }
        } else if (hiddenByBakery.delete(id)) {
          te.removeComponent(id, "Visibility");
        }
      }
    }
    '''
    # Follow lateral walking only. No street velocity look-ahead or corridor zoom.
    assignment = 'oe,rx,' + data + ',{pivotX:60+(Qe-60)*.33}'
    source = source.replace(init, setup + init).replace(tick, tick + visibility)
    return source.replace(ROOM, ROOM.replace('oe,rx', assignment))

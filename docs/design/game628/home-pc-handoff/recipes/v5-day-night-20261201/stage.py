"""Stage independently switchable daylight materials and night lighting for V5."""
from copy import deepcopy
import json
from math import cos, radians, sin, tan
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DIST = Path(__file__).resolve().parent / "dist"
ART = DIST / "art/home-day-night"
ART.mkdir(exist_ok=True)
SCENE = json.loads((DIST / "scenes/my-home-v5-warm-base.json").read_text())
ASSETS = SCENE["assets"]
WORLD = SCENE["manifest"]["entities"]
VISIBILITY = {"env.day": [], "env.night": []}


def patch(entity, component, **values):
    return dict(entity=entity, component=component, values=values)


def add_texture(key, pixels):
    image = Image.fromarray(np.uint8(np.clip(pixels,0,255)))
    path = ART / (key + ".png")
    image.save(path, optimize=True)
    ASSETS.append(dict(kind="texture",key=key,src="/" + str(path.relative_to(DIST)),
                       width=image.width,height=image.height))


def source(key):
    binding = next(asset for asset in ASSETS if asset["key"] == key)
    return np.asarray(Image.open(DIST / binding["src"][1:]).convert("RGB"), dtype=float)


def pair(entity, night_variant):
    """Only the selected visual receiver contributes to lighting or shadows."""
    day_variant = WORLD.pop(entity)
    for phase, variant in (("day",day_variant),("night",night_variant)):
        key = f"weather-{phase}-{entity}"
        variant["Visibility"] = dict(visible=phase=="day",active=True)
        WORLD[key] = variant
        for action, patches in VISIBILITY.items():
            patches.append(patch(key,"Visibility",visible=action=="env."+phase))


def floor_projection(sx, sy, size):
    camera = WORLD["camera"]["Camera3D"]
    pitch, distance = camera["pitch"], camera["distance"]
    eye = np.array((camera["pivotX"],camera["pivotY"]+distance*sin(pitch),
                    camera["pivotZ"]+distance*cos(pitch)))
    spread = tan(radians(camera["fov"]/2))
    ray = np.array(((2*sx-1)*1672/941*spread,
                    -sin(pitch)+(1-2*sy)*spread*cos(pitch),
                    -cos(pitch)-(1-2*sy)*spread*sin(pitch)))
    x,_,z = eye - ray * eye[1]/ray[1]
    return ((x+3.27)/6.86*size[0], (z+2.52)/6.3*size[1])


width,height = 768,704
y,x = np.mgrid[:height,:width]
row_height = height/25
row = (y/row_height).astype(int)
stride = width*.206
board = np.floor((x+row*width*.064)/stride).astype(int)
seam = (y % row_height < 1.18) | ((x + row*width*.064) % stride < 1.05)
wood_fiber = .025*np.sin(y*.68+np.sin(x*.012)*.54)+.013*np.sin(y*1.83+x*.01)
grain = (1+wood_fiber)*np.where(seam,.87,1)*(1+((row*7+board*13)%7-3)*.012)
oak = grain[...,None] * (171,116,75)
add_texture("oak-no-sun",oak)
add_texture("oak-roughness",np.clip(171+510*wood_fiber+25*seam,115,213))

mask = Image.new("L",(width,height))
draw = ImageDraw.Draw(mask)
rng = Random(628)
for center_x, center_y, count, scale, intensity in [
    (.279,.576,11,.76,155),(.341,.605,7,.75,148),
    (.785,.610,7,.71,145),(.820,.668,8,.95,173),
    (.843,.743,10,1.03,184),(.876,.811,8,1.05,179),(.836,.872,6,1.08,167),
]:
    for _ in range(count):
        px = center_x+rng.uniform(-.026,.027)*scale
        py = center_y+rng.uniform(-.025,.025)*scale
        a,b = rng.uniform(.004,.009)*scale,rng.uniform(.004,.012)*scale
        shape = ((px-a,py+b*.52),(px-a*.12,py-b*.66),(px+a,py-b),(px+a*.55,py+b*.08))
        polygon = [floor_projection(u,v,(width,height)) for u,v in shape]
        draw.polygon(polygon,fill=rng.randint(intensity-44,intensity+13))
light = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.4)),dtype=float)[...,None]/255
add_texture("oak-daylight",oak+light*np.array((75,70,37)))

floor = WORLD["home-floor"]["Material3D"]
floor.update(map="oak-daylight",emissiveMap="oak-daylight",emissiveIntensity=.11,
             roughness=.96,roughnessMap="oak-roughness")
floor["surface"].update(normal=.026,rough=.032)
floor_night = deepcopy(WORLD["home-floor"])
floor_night["Material3D"].update(map="oak-no-sun",emissiveIntensity=0)
floor_night["Material3D"].pop("emissiveMap",None)
pair("home-floor",floor_night)

for entity, source_key, tint in (
    ("left-wall","cycles-shell-left",(231,184,150)),("right-wall","cycles-shell-right",(229,181,150)),
    ("back-left","cycles-shell-back-left",(231,184,151)),
    ("back-right","cycles-shell-back-right",(232,186,154)),
    ("back-under","cycles-shell-back-under",(231,183,150)),
):
    original = source(source_key)
    soft_grain = original-np.asarray(Image.fromarray(original.astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)))
    key = "night-plaster-"+entity
    add_texture(key,np.array(tint)+.3*np.clip(soft_grain,-12,12))
    variant = deepcopy(WORLD[entity])
    variant["Material3D"].update(map=key,emissiveIntensity=0)
    variant["Material3D"].pop("emissiveMap",None)
    pair(entity,variant)

exterior = source("cozy-exterior")
luma = exterior @ np.array((.23,.63,.14))
night = np.array((10,17,29)) + luma[...,None] * np.array((.115,.155,.235))
view_height,view_width = luma.shape
pane = Image.new("L",(view_width,view_height))
panes = ImageDraw.Draw(pane)
for x0,x1 in ((.279,.298),(.303,.319),(.325,.344),(.349,.369)):
    panes.rectangle(tuple(round(v*k) for v,k in zip((x0,.446,x1,.611),(view_width,view_height,view_width,view_height))),fill=168)
glow = np.asarray(pane.filter(ImageFilter.GaussianBlur(3.2)),dtype=float)[...,None]/255
night += glow*np.array((99,56,18))
add_texture("exterior-blue-hour",night)
day_view = WORLD["exterior-printed-card"]
card = day_view.pop("Billboard3D")
# Keep the same review-camera coverage while moving the printed view behind
# the incoming sun ray, so the picture cannot shadow the sofa through the window.
camera = WORLD["camera"]["Camera3D"]
eye_x = camera["pivotX"]
eye_y = camera["pivotY"] + camera["distance"]*sin(camera["pitch"])
eye_z = camera["pivotZ"] + camera["distance"]*cos(camera["pitch"])
position = day_view["Transform3D"]
far_z = -9.8
ratio = (eye_z-far_z)/(eye_z-position["z"])
position.update(x=eye_x + (position["x"]-eye_x)*ratio,
                y=eye_y + (position["y"]-eye_y)*ratio,z=far_z)
day_view["Mesh3D"] = dict(shape="plane",width=card["width"]*ratio,
                          height=card["height"]*ratio,frontTint=0xffffff)
day_view["Material3D"] = dict(map=card["tex"],color=0xffffff,shading="flat")
far_view = deepcopy(day_view)
far_view["Material3D"]["map"] = "exterior-blue-hour"
pair("exterior-printed-card",far_view)

WORLD["sconce-glow"]["Light3D"].update(range=2.6,color=0xffbd80)
presets = SCENE["environment"]["presets"]
presets["lamp-on"]["patches"][0]["values"]["intensity"] = 5.6
presets["env.day"] = {"label":"白天","patches": VISIBILITY["env.day"] + [
    patch("sun","Light3D",intensity=.86,color=0xffda96,dirX=-.67,dirY=-.48,dirZ=1),
    patch("ambient","Light3D",intensity=1.18,color=0xffe1c3),
    patch("window-day-fill","Light3D",intensity=.94,color=0xffdec0,dirX=-.43,dirY=-.63,dirZ=-.57),
]}
presets["env.night"] = {"label":"夜晚","patches": VISIBILITY["env.night"] + [
    patch("sun","Light3D",intensity=0),
    patch("ambient","Light3D",intensity=.56,color=0x98a6cf),
    patch("window-day-fill","Light3D",intensity=.43,color=0x9ebcff,dirX=-.15,dirY=-.54,dirZ=1),
]}
# The existing host owns a single environment tween. Instant pulses keep independent
# day/night and lamp actions deterministic even when controls are tapped rapidly.
SCENE["environment"].update(initial="env.day",durationMs=0)

overlay = next(node for node in SCENE["layout"]["children"] if node["id"]=="home-overlay")
lamp = next(node for node in overlay["children"] if node["id"]=="home-light-controls")
clock = deepcopy(lamp)
clock["id"] = "home-time-controls"
clock["layout"]["parentAnchor"]["offset"]["y"] = 64
for button,action,label in zip(clock["children"],("env.day","env.night"),("白天","夜晚")):
    button["id"] = action.replace(".","-")
    button["props"].update(label=label,action=action)
overlay["children"].append(clock)
(DIST / "scenes/my-home-v5.json").write_text(json.dumps(SCENE,ensure_ascii=False,indent=2)+"\n")

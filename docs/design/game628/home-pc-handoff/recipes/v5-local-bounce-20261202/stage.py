"""Build the local bounce pass over the existing V5 day/night scene."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

DIST = Path(__file__).resolve().parent / "dist"
ART = DIST / "art/home-local-bounce"
ART.mkdir(exist_ok=True)
SCENE = json.loads((DIST/"scenes/my-home-v5-bounce-base.json").read_text())
WORLD = SCENE["manifest"]["entities"]
PRESETS = SCENE["environment"]["presets"]
DAY_FLOOR = "weather-day-home-floor"
NIGHT_FLOOR = "weather-night-home-floor"


def patch(preset, entity, component, **values):
    PRESETS[preset]["patches"].append(dict(entity=entity, component=component, values=values))


def image_asset(key, pixels):
    image = Image.fromarray(np.clip(pixels,0,255).astype(np.uint8))
    path = ART/(key + ".png")
    image.save(path,optimize=True)
    SCENE["assets"].append(dict(kind="texture",key=key,src="/" + str(path.relative_to(DIST)),
                                width=image.width,height=image.height))


def ground_grid(width, height):
    # Box top: U follows +X and image rows follow +Z, like the existing oak bake.
    y,x = np.mgrid[:height,:width]
    return -3.27 + 6.86*(x+.5)/width, -2.52 + 6.30*(y+.5)/height


day_map = next(a for a in SCENE["assets"] if a["key"] == "oak-daylight")
oak = np.asarray(Image.open(DIST/day_map["src"][1:]).convert("RGB"), dtype=float)
x,z = ground_grid(oak.shape[1],oak.shape[0])
# Warm receiver area next to the sofa, visible between the rug and the table.
day_receiver = np.exp(-(((x+1.28)/.63)**2 + ((z-.52)/.9)**2))
image_asset("oak-sofa-receiver", oak + day_receiver[...,None]*(18,14,6))
WORLD[DAY_FLOOR]["Material3D"].update(map="oak-sofa-receiver",emissiveMap="oak-sofa-receiver")

x,z = ground_grid(192,176)
night_receiver = np.exp(-(((x-1.93)/.92)**2 + ((z+1.32)/.79)**2))
night_receiver = np.clip((night_receiver-.016)/.984,0,1)
image_asset("oak-lamp-bounce", night_receiver[...,None]*np.array((161,112,73)))
WORLD[NIGHT_FLOOR]["Material3D"].update(emissive=0,emissiveMap="oak-lamp-bounce",emissiveIntensity=0)
patch("lamp-on",NIGHT_FLOOR,"Material3D",emissive=0xfeddb5,emissiveIntensity=.15)
patch("lamp-off",NIGHT_FLOOR,"Material3D",emissive=0,emissiveIntensity=0)

# Keep the original window and sky. The added light represents oak's first
# bounce toward the sofa. Point it below the floor at night. When the practical
# lamp is on, hand it the third direct-light slot instead of adding a fourth.
WORLD["sofa-oak-bounce"] = {
    "Light3D":dict(kind="spot",intensity=1.38,color=0xffc188,x=-.65,y=-.035,z=.62,
                   dirX=-1,dirY=.48,dirZ=-.09,range=2.10,decay=2,angle=.65,
                   penumbra=.89,castShadow=False)
}
patch("env.day","sofa-oak-bounce","Light3D",dirX=-1,dirY=.48,dirZ=-.09)
patch("env.night","sofa-oak-bounce","Light3D",dirX=0,dirY=-1,dirZ=0)
patch("lamp-on","sofa-oak-bounce","Light3D",intensity=0)
patch("lamp-off","sofa-oak-bounce","Light3D",intensity=1.38)

(DIST/"scenes/my-home-v5.json").write_text(json.dumps(SCENE,ensure_ascii=False,indent=2)+"\n")

"""Build the isolated Game 628 V5 color and proportion candidate."""
import io
import json
from math import cos, sin, tan, radians
from pathlib import Path
from random import Random
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

DIST = Path(__file__).resolve().parent / "dist"
ART = DIST / "art/home-v5-cozy"
ART.mkdir(exist_ok=True)
SCENE = json.loads((DIST / "scenes/my-home-v5-prior.json").read_text())
ASSETS = SCENE["assets"]
OBJECTS = SCENE["manifest"]["entities"]


def asset(key):
    return next(item for item in ASSETS if item["key"] == key)


def add_image(key, suffix, image):
    name = key + suffix
    image.save(ART / name)
    ASSETS.append(dict(kind="texture", key=key, src="/art/home-v5-cozy/" + name,
                       width=image.width, height=image.height))


def source_image(key):
    return Image.open(DIST / asset(key)["src"][1:]).convert("RGB")


def point_on_wall(x, y, size, left):
    """Map V5 screen landmarks back onto the fixed wall face at the review camera."""
    pitch = .267
    eye = np.array((.02, .8 + 4.35 * sin(pitch), -.43 + 4.35 * cos(pitch)))
    ray = np.array((0., -sin(pitch), -cos(pitch)))
    ray += (2*x - 1) * (1672/941) * tan(radians(35/2)) * np.array((1., 0., 0.))
    ray += (1 - 2*y) * tan(radians(35/2)) * np.array((0., cos(pitch), -sin(pitch)))
    axis, plane = (0, -2.795) if left else (2, -2.51)
    hit = eye + ray * ((plane - eye[axis]) / ray[axis])
    if left:
        u, v = (3.85-hit[2])/6.6, 1-hit[1]/3
    else:
        u, v = (hit[0]+.29+1.485)/2.97, 1-hit[1]/.96
    return (u * size[0], v * size[1])


def paint_sun(size, left):
    mask = Image.new("L", size)
    draw = ImageDraw.Draw(mask)
    rng = Random(628)
    if left:
        for group in range(6):
            for row in range(4):
                x = .032 + group * .010 - row * .004 + rng.uniform(-.005,.005)
                y = .15 + row * .071 + group * .015 + rng.uniform(-.011,.011)
                dx, dy = rng.uniform(.005,.009), rng.uniform(.025,.055)
                outline = ((x-dx,y+dy),(x-dx*.35,y-dy*.25),(x+dx,y-dy),(x+dx*.55,y+dy*.25))
                draw.polygon([point_on_wall(*p,size,left) for p in outline],fill=rng.randint(139,238))
    else:
        for i in range(5):
            x = .323+.024*i
            outline = ((x-.02,.423),(x-.004,.381),(x+.009,.384),(x-.006,.426))
            draw.polygon([point_on_wall(*p,size,left) for p in outline],fill=191-13*i)
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(1.2)),dtype=float)[...,None] / 255


for entity, key in (("left-wall","left"),("right-wall","right"),("back-left","back-left"),
                    ("back-right","back-right"),("back-under","back-under")):
    source = source_image("cycles-shell-"+key)
    pixels = np.asarray(source,dtype=float)
    warm = np.clip(pixels * (1.008,.885,.853),0,255)
    if key in ("left","back-under"):
        motif = paint_sun(source.size,key=="left")
        warm += motif * (np.array((255.,233.,159.))-warm) * .98
    candidate = "cozy-" + key
    add_image(candidate,".png",Image.fromarray(np.uint8(np.clip(warm,0,255))))
    mat = OBJECTS[entity]["Material3D"]
    mat.update(map=candidate,emissiveMap=candidate,emissiveIntensity=.34)

exterior = source_image("home-exterior-card")
pixel = np.asarray(exterior,dtype=float)
leaf = np.clip((pixel[:,:,1]-pixel[:,:,2]-12)/72,0,1)[...,None]
saturated = np.asarray(ImageEnhance.Color(exterior).enhance(1.55),dtype=float)
graded = pixel*(1-leaf) + (saturated*np.array((1.28,1.23,.91)) + (15,9,0)) * leaf
add_image("cozy-exterior",".png",Image.fromarray(np.uint8(np.clip(graded,0,255))))
OBJECTS["exterior-printed-card"]["Billboard3D"]["tex"] = "cozy-exterior"


def adjust_model(entity, stretch, color_by_name, lift_oak=False):
    model = OBJECTS[entity]["Model3D"]
    definition = asset(model["modelKey"])
    raw = (DIST / definition["src"][1:]).read_bytes()
    length = struct.unpack_from("<I",raw,12)[0]
    doc = json.loads(raw[20:20+length])
    binary = bytearray(raw[28+length:])
    for scene in doc["scenes"]:
        scene["nodes"] = [len(doc["nodes"])]
    roots = json.loads(raw[20:20+length])["scenes"][0]["nodes"]
    doc["nodes"].append(dict(name="V5 proportions",scale=stretch,children=roots))
    for mat in doc["materials"]:
        mult = color_by_name.get(mat.get("name"))
        if mult:
            pbr = mat.setdefault("pbrMetallicRoughness",{})
            original = pbr.get("baseColorFactor",[1,1,1,1])
            pbr["baseColorFactor"] = [min(1,a*b) for a,b in zip(original,mult)] + [original[3]]
    if lift_oak:
        for mat in doc["materials"]:
            pbr = mat["pbrMetallicRoughness"]
            pbr["roughnessFactor"] = .50
            texture = doc["textures"][pbr["baseColorTexture"]["index"]]
            image = doc["images"][texture["source"]]
            view = doc["bufferViews"][image["bufferView"]]
            start = view.get("byteOffset",0)
            pixels = Image.open(io.BytesIO(binary[start:start+view["byteLength"]])).convert("RGB")
            pixels = np.asarray(pixels,dtype=float) / 255
            lifted = np.clip(pixels**.81 * (1.035,1.008,.97) * 255,0,255)
            out = io.BytesIO()
            Image.fromarray(lifted.astype(np.uint8)).save(out,format="PNG")
            data = out.getvalue()
            binary.extend(b"\0"*(-len(binary)%4))
            image.update(bufferView=len(doc["bufferViews"]),mimeType="image/png")
            doc["bufferViews"].append(dict(buffer=0,byteOffset=len(binary),byteLength=len(data)))
            binary.extend(data)
    binary.extend(b"\0"*(-len(binary)%4))
    doc["buffers"][0]["byteLength"] = len(binary)
    tail = struct.pack("<I4s",len(binary),b"BIN\0") + binary
    packed = json.dumps(doc,separators=(",",":")).encode()
    packed += b" "*(-len(packed)%4)
    out = ART/(entity+".glb")
    out.write_bytes(struct.pack("<4sIIII",b"glTF",2,20+len(packed)+len(tail),len(packed),0x4e4f534a)+packed+tail)
    key = model["modelKey"]+"-cozy"
    ASSETS.append(dict(key=key,kind="model",src="/art/home-v5-cozy/"+out.name))
    model["modelKey"] = key


table_height_factor = .905
adjust_model("worktop",(1.18,table_height_factor,1.50),{},lift_oak=True)
adjust_model("stool",(1.17,.92,1.17),{},lift_oak=True)
OBJECTS["stool"]["Transform3D"]["z"] = .015
adjust_model("v5-sofa",(1.025,1.075,1.075),{"cream_linen":(1,.94,.86),"checked_linen":(.83,.91,1)})
table_y = .8944*table_height_factor
OBJECTS["plant-table"]["Transform3D"]["y"] = table_y
OBJECTS["plant-table"]["Model3D"]["scale"] = 1.53
OBJECTS["mark-table"]["Transform3D"]["y"] = table_y+.003
OBJECTS["mark-table"]["Mesh3D"].update(width=.87*1.18,height=.63*1.50)

OBJECTS["ambient"]["Light3D"].update(intensity=1.18,color=0xffe1c3)
OBJECTS["sun"]["Light3D"].update(intensity=.86,color=0xffda96,dirX=-.67,dirY=-.48,dirZ=1)
OBJECTS["window-day-fill"]["Light3D"].update(intensity=.94,color=0xffdec0,dirX=-.43,dirY=-.63,dirZ=-.57)
OBJECTS["home-floor"]["Material3D"]["emissiveIntensity"] = .22
(DIST/"scenes/my-home-v5.json").write_text(json.dumps(SCENE,ensure_ascii=False,indent=2)+"\n")

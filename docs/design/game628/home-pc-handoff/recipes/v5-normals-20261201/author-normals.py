"""Add neutral, tangent-space surface relief to an isolated Game628 candidate."""
import hashlib
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
ART = DIST / "art/home-normals"
ART.mkdir(exist_ok=True)
BASE = json.loads((ROOT / "base-scene.json").read_text())
ENTITIES = BASE["manifest"]["entities"]
ASSETS = BASE["assets"]
RNG = np.random.default_rng(628)
existing = {item["key"]: item for item in ASSETS}


def normal_map(height, strength):
    """OpenGL +Y tangent-space channel orientation, with edge-safe gradients."""
    dy, dx = np.gradient(height)
    vector = np.stack((-dx*strength, dy*strength, np.ones_like(height)), axis=-1)
    vector /= np.linalg.norm(vector, axis=-1, keepdims=True)
    return Image.fromarray(np.uint8(np.clip(np.round(127.5*(vector+1)),0,255)))


def fields(w, h):
    y, x = np.mgrid[0:h, 0:w]
    return x, y


def oak_tile(w=512, h=512):
    x,y=fields(w,h)
    wav=y+1.9*np.sin(x*.038)+.72*np.sin(x*.119+y*.031)
    return (.51*np.sin(wav*.55)+.24*np.sin(wav*1.1)+
            .12*np.sin(wav*2.0)+.07*np.sin((x+y)*.19))


def floor_tile(w=768, h=704):
    x,y=fields(w,h)
    pitch=h/25
    row=np.floor(y/pitch)
    side=(x+row*(w*.064))%(w*.206)
    along=np.minimum(y%pitch,pitch-y%pitch)
    cross=np.minimum(side,w*.206-side)
    seams=.47*np.exp(-(along/1.34)**2)+.36*np.exp(-(cross/1.12)**2)
    return oak_tile(w,h)*.51-seams


def linen_tile(w=512, h=512):
    x,y=fields(w,h)
    drape=.24*np.sin(y*.12+1.6*np.cos(x*.024))
    return (.27*np.sin(x*np.pi/3.1)*np.cos(y*np.pi/3.3)+
            .14*np.cos(y*np.pi/4.7)+drape)


def plaster_tile(w=512, h=512):
    raw=Image.fromarray(RNG.integers(0,256,(h,w),dtype=np.uint8))
    medium=np.asarray(raw.filter(ImageFilter.GaussianBlur(1.3)),dtype=float)/255
    fine=np.asarray(raw.filter(ImageFilter.GaussianBlur(.53)),dtype=float)/255
    return .64*medium+.14*fine


def png_bytes(image):
    stream=io.BytesIO()
    image.save(stream,format="PNG",optimize=True)
    return stream.getvalue()


def texture_asset(key, image):
    path=ART/(key+".png")
    path.write_bytes(png_bytes(image))
    w,h=image.size
    ASSETS.append({"key":key,"kind":"texture","src":"/"+str(path.relative_to(DIST)),"width":w,"height":h})


floor=normal_map(floor_tile(),1.30)
wall=normal_map(plaster_tile(),.86)
texture_asset("home-oak-floor-normal",floor)
texture_asset("home-chalk-plaster-normal",wall)
ENTITIES["home-floor"]["Material3D"].update(normalMap="home-oak-floor-normal",roughness=.72)
for name in ("left-wall","right-wall","back-left","back-right","back-under"):
    ENTITIES[name]["Material3D"]["normalMap"]="home-chalk-plaster-normal"

wood=normal_map(oak_tile(),1.29)
cloth=normal_map(linen_tile(),1.08)
ceramic=normal_map(plaster_tile(256,256),.36)
maps={"wood":wood,"cloth":cloth,"ceramic":ceramic}


def finish_model(entity_id, bindings):
    entity=ENTITIES[entity_id]
    key=entity["Model3D"]["modelKey"]
    source=DIST/existing[key]["src"].lstrip("/")
    data=source.read_bytes()
    length, =struct.unpack_from("<I",data,12)
    gltf=json.loads(data[20:20+length])
    offset=20+length
    blob=bytearray(data[offset+8:])
    textures={}
    changed=[]
    for material in gltf["materials"]:
        name=material.get("name","")
        if name not in bindings:
            continue
        kind, scale = bindings[name]
        if kind not in textures:
            bitmap=png_bytes(maps[kind])
            blob.extend(b"\0"*(-len(blob)%4))
            views=gltf["bufferViews"]
            views.append({"buffer":0,"byteOffset":len(blob),"byteLength":len(bitmap)})
            blob.extend(bitmap)
            images=gltf.setdefault("images",[])
            images.append({"bufferView":len(views)-1,"mimeType":"image/png","name":kind+" relief"})
            table=gltf.setdefault("textures",[])
            table.append({"source":len(images)-1})
            textures[kind]=len(table)-1
        material["normalTexture"]={"index":textures[kind],"scale":scale}
        changed.append(name)
    assert changed,source
    for mesh in gltf["meshes"]:
        for primitive in mesh["primitives"]:
            if gltf["materials"][primitive["material"]].get("name") in changed:
                assert "TEXCOORD_0" in primitive["attributes"],source
    blob.extend(b"\0"*(-len(blob)%4))
    gltf["buffers"][0]["byteLength"]=len(blob)
    js=json.dumps(gltf,separators=(",",":")).encode()
    js+=b" "*(-len(js)%4)
    output=ART/(entity_id+"-relief.glb")
    output.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(js)+len(blob),len(js),0x4e4f534a)
                       +js+struct.pack("<I4s",len(blob),b"BIN\0")+blob)
    new_key=key+"-relief"
    ASSETS.append({"key":new_key,"kind":"model","src":"/"+str(output.relative_to(DIST))})
    entity["Model3D"]["modelKey"]=new_key
    return {"file":str(output.relative_to(DIST)),"base":str(source.relative_to(DIST)),
            "materialNames":changed,"sha256":hashlib.sha256(output.read_bytes()).hexdigest()}

changes=[
    finish_model("worktop",{"v5_warm_oak":("wood",.82)}),
    finish_model("low-cabinet",{"v5_warm_oak":("wood",.44)}),
    finish_model("stool",{"v5_warm_oak":("wood",.44)}),
    finish_model("v5-sofa",{"v5_warm_oak":("wood",.31),"cream_linen":("cloth",.64),"checked_linen":("cloth",.33)}),
    finish_model("v5-sink",{"v5_warm_oak":("wood",.39),"v5_olive_kitchen":("ceramic",.26)}),
]
(DIST/"scenes/my-home-v5.json").write_text(json.dumps(BASE,ensure_ascii=False,indent=2)+"\n")
(DIST/"scenes/my-home-normal-baseline.json").write_bytes((ROOT/"base-scene.json").read_bytes())
(ROOT/"material-provenance.json").write_text(json.dumps(changes,indent=2)+"\n")

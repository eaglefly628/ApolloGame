"""Bake mesh-local AO at vertices and encode it with a glTF red-channel AO ramp.

Uses Blender's BVH offline. No floor, walls, other furniture, or runtime light
participates. Keep geometry and base-map UVs; write dedicated AO UV coordinates.
"""
from array import array
import hashlib
import json
import math
from pathlib import Path
import struct
import zlib

from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
ART = DIST / "art/home-ao"
ART.mkdir(exist_ok=True)
BASE = (ROOT / "base-scene.json").read_bytes()
SCENE = json.loads(BASE)
ENTITIES = SCENE["manifest"]["entities"]
ASSETS = SCENE["assets"]
MODELS = {asset["key"]:asset["src"] for asset in ASSETS}
CONFIG = {
    "worktop": (.14,.26), "low-cabinet": (.085,.28),
    "v5-sofa": (.11,.26), "stool": (.09,.24),
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def png_chunk(kind, data):
    return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data)&0xffffffff)


def ramp_png():
    # R encodes occlusion. G/B white are inert; this is a linear-data texture.
    line = b"\x00"+bytes(channel for i in range(256) for channel in (i,255,255))
    return (b"\x89PNG\r\n\x1a\n"+png_chunk(b"IHDR",struct.pack(">IIBBBBB",256,4,8,2,0,0,0))+
            png_chunk(b"IDAT",zlib.compress(line*4,9))+png_chunk(b"IEND",b""))


def values(doc, binary, index, arity):
    acc=doc["accessors"][index]
    view=doc["bufferViews"][acc["bufferView"]]
    fmt={5121:"B",5123:"H",5125:"I",5126:"f"}[acc["componentType"]]*arity
    fmt="<"+fmt
    stride=view.get("byteStride",struct.calcsize(fmt))
    offset=view.get("byteOffset",0)+acc.get("byteOffset",0)
    return [struct.unpack_from(fmt,binary,offset+stride*i) for i in range(acc["count"])]


def append_bytes(doc, binary, data, target=None):
    binary.extend(b"\0"*(-len(binary)%4))
    view={"buffer":0,"byteOffset":len(binary),"byteLength":len(data)}
    if target:
        view["target"] = target
    doc["bufferViews"].append(view)
    binary.extend(data)
    return len(doc["bufferViews"])-1


def ambient_at(tree, position, normal, distance):
    # Cosine-weighted hemisphere samples. Small bias avoids self-hits on
    # bevel triangles; distance falloff confines the effect to nearby joinery.
    up=Vector((0,0,1)) if abs(normal.z)<.84 else Vector((0,1,0))
    tangent=up.cross(normal).normalized()
    bitangent=normal.cross(tangent)
    source=position+normal*.0018
    occluded=0.0
    count=24
    for i in range(count):
        radial=math.sqrt((i+.5)/count)
        angle=i*2.399963229728653
        ray=(tangent*(math.cos(angle)*radial)+bitangent*(math.sin(angle)*radial)+
             normal*math.sqrt(1-radial*radial))
        _,_,_,hit=tree.ray_cast(source,ray,distance)
        if hit is not None:
            occluded+=(1-hit/distance)**1.35
    return max(.28,1-occluded/count)


def uses_secondary_uv(material):
    # The relightable table retains an old UV1 accessor, but no texture reads
    # it. Refuse to overwrite it when an existing data map actually uses it.
    for key,item in material.items():
        if key.endswith("Texture") and isinstance(item,dict) and item.get("texCoord",0)==1:
            return True
    for key,item in material.get("pbrMetallicRoughness",{}).items():
        if key.endswith("Texture") and item.get("texCoord",0)==1:
            return True
    return False


def bake(entity_id, distance, strength):
    entity=ENTITIES[entity_id]
    key=entity["Model3D"]["modelKey"]
    relative=MODELS[key].lstrip("/")
    raw=(DIST/relative).read_bytes()
    json_size,=struct.unpack_from("<I",raw,12)
    doc=json.loads(raw[20:20+json_size])
    binary=bytearray(raw[28+json_size:])
    positions=[]; faces=[]; primitives=[]
    by_mesh={}
    for node in doc["nodes"]:
        if "mesh" in node:
            assert node["mesh"] not in by_mesh and not any(k in node for k in ("matrix","rotation","scale","children")), relative
            by_mesh[node["mesh"]]=Vector(node.get("translation",(0,0,0)))
    for mesh_id,mesh in enumerate(doc["meshes"]):
        for primitive in mesh["primitives"]:
            assert primitive.get("mode",4)==4
            attr=primitive["attributes"]
            start=len(positions)
            local=[Vector(v)+by_mesh[mesh_id] for v in values(doc,binary,attr["POSITION"],3)]
            normals=[Vector(v).normalized() for v in values(doc,binary,attr["NORMAL"],3)]
            indices=[v[0]+start for v in values(doc,binary,primitive["indices"],1)]
            faces.extend(zip(indices[0::3],indices[1::3],indices[2::3]))
            positions.extend(local)
            primitives.append((primitive,local,normals))
    tree=BVHTree.FromPolygons(positions,faces,all_triangles=True)
    bitmap=doc.setdefault("images",[])
    bitmap.append({"bufferView":append_bytes(doc,binary,ramp_png()),"mimeType":"image/png","name":"Linear occlusion ramp"})
    textures=doc.setdefault("textures",[])
    samplers=doc.setdefault("samplers",[])
    samplers.append({"magFilter":9729,"minFilter":9729,"wrapS":33071,"wrapT":33071})
    textures.append({"source":len(bitmap)-1,"sampler":len(samplers)-1})
    shading=[material for material in doc["materials"]]
    assert all(not uses_secondary_uv(item) for item in shading)
    for item in shading:
        item["occlusionTexture"]={"index":len(textures)-1,"texCoord":1,"strength":strength}

    samples=[]
    for primitive,loc,norm in primitives:
        occlusion=[ambient_at(tree,pos,n,distance) for pos,n in zip(loc,norm)]
        uv=array("f",(c for ao in occlusion for c in ((ao*255+.5)/256,.5)))
        samples.extend(occlusion)
        doc["accessors"].append({"bufferView":append_bytes(doc,binary,uv.tobytes(),34962),
                                  "componentType":5126,"count":len(loc),"type":"VEC2"})
        primitive["attributes"]["TEXCOORD_1"]=len(doc["accessors"])-1

    binary.extend(b"\0"*(-len(binary)%4))
    doc["buffers"][0]["byteLength"]=len(binary)
    packed=json.dumps(doc,separators=(",",":")).encode()
    packed+=b" "*(-len(packed)%4)
    content=(struct.pack("<4sIIII",b"glTF",2,28+len(packed)+len(binary),len(packed),0x4e4f534a)+
             packed+struct.pack("<I4s",len(binary),b"BIN\0")+binary)
    output=ART/(entity_id+"-ao.glb")
    output.write_bytes(content)
    path=str(output.relative_to(DIST))
    new_key=key+"-ao"
    ASSETS.append({"key":new_key,"kind":"model","src":"/"+path})
    entity["Model3D"]["modelKey"]=new_key
    record={"entity":entity_id,"base":relative,"file":path,"baseSha":sha(raw),"sha256":sha(content),
            "vertices":len(samples),"medianAO":round(sorted(samples)[len(samples)//2],3),
            "below95Percent":sum(ao<.95 for ao in samples),"strength":strength,"reachMeters":distance,
            "byteDelta":len(content)-len(raw)}
    print(record,flush=True)
    return record


records=[bake(name,*parameters) for name,parameters in CONFIG.items()]
on=json.dumps(SCENE,ensure_ascii=False,indent=2).encode()+b"\n"
(DIST/"scenes/my-home-v5.json").write_bytes(on)
(DIST/"scenes/my-home-no-material-ao.json").write_bytes(BASE)
(ROOT/"ao-provenance.json").write_text(json.dumps(
    {"offScene":sha(BASE),"onScene":sha(on),"models":records},indent=2)+"\n")

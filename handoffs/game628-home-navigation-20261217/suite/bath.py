"""Bathroom geometry in local metres, rear left corner at the origin."""
import bpy, math
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,hexcolor):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(hexcolor))+(1,)
    mat.roughness=.53
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Roughness'].default_value=mat.roughness
    return mat
cream=material('Warm porcelain','fff5df')
ivory=material('Ivory','eddac0')
mint=material('Celadon','adc2aa')
wall=material('Plaster','f1c69e')
wood=material('Oak','ae703e')
gold=material('Brass','cb8a36')
green=material('Bay','436546')
glass=material('Frost','ffdd82')
mirror=material('Silver glass','b5d0c9')
tan=material('Reed','c58f55')
def box(x,z,h,w,d,t,mat,r=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,h))
    obj=bpy.context.object
    obj.dimensions=(w,d,t)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if r:
        bevel=obj.modifiers.new('Soft edge','BEVEL')
        bevel.width=r
        bevel.segments=3
    obj.data.materials.append(mat)
    return obj
def oval(x,z,h,w,d,t,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=(x,-z,h))
    obj=bpy.context.object
    obj.dimensions=(w,d,t)
    obj.data.materials.append(mat)
    return obj
def bowl(x,z,h,w,d,t,mat):
    verts=[]
    faces=[]
    for scale,level in [(.65,0),(.83,.06),(.98,.93),(1,.98),(.97,1),(.86,1),(.83,.94),(.72,.22),(.63,.18),(.001,.18)]:
        for i in range(48):
            angle=math.pi*i/24
            def curve(v):return math.copysign(abs(v)**.62,v)
            verts.append((x+w*.5*scale*curve(math.cos(angle)),-z+d*.5*scale*curve(math.sin(angle)),h+level*t))
            if len(verts)>48:
                a=len(verts)-1
                b=a-47 if i==47 else a+1
                faces.append((a-48,b-48,b,a))
    mesh=bpy.data.meshes.new('Glazed ceramic')
    mesh.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new('Basin',mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    for poly in mesh.polygons:poly.use_smooth=True
# Tile floor and half-height wainscot.
box(1.3,2.7,-.055,2.6,5.4,.1,ivory)
box(1.3,-.05,1.5,2.72,.1,3,wall)
box(-.05,2.7,1.5,.1,5.4,3,wall)
box(1.3,5.43,.095,2.6,.12,.19,wall)
for i in range(10):
    for j in range(20):
        x=(i+.5)*.26
        z=(j+.5)*.27
        box(x,z,.001,.255,.265,.01,mint if (i+j)%2 else cream)
        if j<4:box(x,.01,(j+.5)*.29,.254,.04,.285,mint)
        if i<4:box(.01,z,(i+.5)*.29,.04,.264,.285,mint)
box(.03,2.7,1.18,.08,5.4,.055,ivory,.015)
box(1.3,.03,1.18,2.6,.08,.055,ivory,.015)
box(1,.062,1.76,1.08,.085,1.08,green,.024)
box(1,.11,1.76,.975,.02,.975,glass)
box(1,.14,1.76,.038,.04,1,green)
box(1,.14,1.76,1,.04,.04,green)
box(1,.11,1.21,1.19,.22,.06,cream,.02)
bowl(1,.72,.01,1.74,1.06,.71,cream)
box(1,.18,.87,.045,.05,.49,gold,.02)
box(1,.33,1.10,.05,.34,.05,gold,.018)
box(1,.48,1.05,.05,.05,.13,gold,.02)
for x in [.84,1.16]:oval(x,.23,.88,.09,.09,.09,gold)
box(1.23,1.24,.54,.34,.092,.42,ivory,.04)
box(1.23,1.29,.41,.34,.01,.03,green)
# Freestanding oak washstand and mirror against the partition.
for x in [1.99,2.49]:
    for z in [1.58,2.48]:box(x,z,.39,.07,.07,.78,wood,.014)
box(2.24,2.03,.78,.66,1.09,.11,wood,.025)
box(2.24,2.03,.21,.55,.94,.065,wood,.015)
for h in [.29,.395]:box(2.19,2.03,h,.44,.59,.102,cream,.044)
bowl(2.19,2.03,.83,.49,.55,.19,cream)
box(2.48,2.03,1,.045,.05,.38,gold,.02)
box(2.39,2.03,1.18,.22,.05,.05,gold,.02)
oval(2.54,2.03,1.65,.085,.76,.91,gold)
oval(2.51,2.03,1.65,.078,.69,.84,mirror)
# Toilet, woven mat and potted fern.
box(.17,3.76,.59,.28,.54,.69,cream,.06)
box(.17,3.76,.95,.32,.57,.065,ivory,.025)
oval(.31,3.57,.83,.07,.07,.07,gold)
box(.44,3.76,.21,.45,.42,.4,cream,.12)
oval(.54,3.76,.39,.73,.56,.34,cream)
oval(.55,3.76,.55,.71,.57,.11,ivory)
oval(.55,3.76,.60,.70,.56,.085,cream)
box(1.11,2.06,.029,.81,1.19,.045,tan,.02)
for i in range(13):box(.75+i*.06,2.06,.05,.045,1.12,.012,ivory,.005)
bowl(.39,2.29,.01,.37,.37,.33,wood)
for i in range(12):
    a=i*math.pi/6
    leaf=oval(.39+.135*math.cos(a),2.29+.135*math.sin(a),.45+.055*(i%3),.14,.09,.46,green if i%2 else mint)
    leaf.rotation_euler=(0,.85,-a)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).with_name('bath.glb')),export_format='GLB')

"""Bathroom geometry in local metres, rear left corner at the origin."""
import bpy, math
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,hexcolor):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(hexcolor))+(1,)
    mat.roughness={'Warm porcelain':.24,'Brass':.3,'Celadon':.38,'Silver glass':.18,'Reed':.90,'Plaster':.85}.get(name,.58)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Roughness'].default_value=mat.roughness
    if name=='Brass':
        shader.inputs['Metallic'].default_value=.42
    if name in ('Frost','Lampshade'):
        shader.inputs['Emission Color'].default_value=mat.diffuse_color
        shader.inputs['Emission Strength'].default_value=.24 if name=='Frost' else 1.55
    return mat
cream=material('Warm porcelain','fff5df')
ivory=material('Ivory','eddac0')
mint=material('Celadon','93ac98')
wall=material('Plaster','efb07d')
wood=material('Oak','ae703e')
gold=material('Brass','e89c38')
green=material('Bay','436546')
glass=material('Frost','f6bf66')
mirror=material('Silver glass','b5d0c9')
tan=material('Reed','c58f55')
bulb=material('Lampshade','ffbf5a')
pool=material('Blue glaze','97bfb8')
reeds=material('Sisal','b77d43')
cloth=material('Flax','f9d9a8')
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
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=(x,-z,h))
    obj=bpy.context.object
    obj.dimensions=(w,d,t)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:poly.use_smooth=True
    return obj
def tube(points,radius,mat,loop=False):
    path=bpy.data.curves.new('Trim','CURVE')
    path.dimensions='3D'
    path.bevel_depth=radius
    path.bevel_resolution=0
    spline=path.splines.new('POLY')
    spline.points.add(len(points)-1)
    for point,(x,z,h) in zip(spline.points,points):
        point.co=(x,-z,h,1)
    spline.use_cyclic_u=loop
    path.materials.append(mat)
    obj=bpy.data.objects.new('Trim',path)
    bpy.context.collection.objects.link(obj)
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
box(1.3,2.7,-.05,2.6,5.4,.1,ivory)
box(1.3,-.05,1.5,2.72,.1,3,wall)
box(-.05,2.7,1.5,.1,5.4,3,wall)
box(1.3,5.43,.095,2.6,.12,.19,wall)
for i in range(10):
    for j in range(20):
        x=(i+.5)*.26
        z=(j+.5)*.27
        box(x,z,.003,.253,.263,.012,mint if (i+j)%2 else ivory)
        if j<4:box(x,.017,(j+.5)*.29,.252,.04,.281,mint)
        if i<4:box(.017,z,(i+.5)*.29,.04,.262,.281,mint)
box(.03,2.7,1.18,.08,5.4,.055,ivory,.015)
box(1.3,.03,1.18,2.6,.08,.055,ivory,.015)
box(1,.062,1.76,1.08,.085,1.08,green,.024)
box(1,.11,1.76,.975,.02,.975,glass)
box(1,.14,1.76,.038,.04,1,green)
box(1,.14,1.76,1,.04,.04,green)
box(1,.11,1.21,1.19,.22,.06,cream,.02)
bowl(1,.72,.01,1.74,1.06,.71,cream)
# Brass wall-mounted taps and curved spout.
for x in [.83,1.17]:
    oval(x,.065,1.0,.1,.06,.1,gold)
    tube([(x,.06,1),(x,.235,1)],.024,gold)
    tube([(x-.055,.235,1),(x+.055,.235,1)],.011,gold)
    tube([(x,.235,.947),(x,.235,1.053)],.011,gold)
tube([(.83,.17,1),(1.17,.17,1)],.025,gold)
tube([(1,.17,1)]+[(1,.30-.13*math.cos(t/12*math.pi),1+.13*math.sin(t/12*math.pi)) for t in range(13)]+[(1,.43,.91)],.021,gold)
oval(1,.43,.91,.053,.053,.043,gold)
# Drape over rolled bath edge, folded top and twin embroidered hem.
box(1.23,1.21,.729,.39,.20,.053,cloth,.023)
box(1.23,1.273,.513,.39,.085,.46,cloth,.039)
for y in [.34,.372]:box(1.23,1.316,y,.369,.012,.017,mint,.005)
for x in [1.068,1.39]:box(x,1.313,.54,.017,.01,.30,ivory,.004)
# Freestanding oak washstand and mirror against the partition.
for x in [1.99,2.49]:
    for z in [1.58,2.48]:box(x,z,.39,.07,.07,.78,wood,.014)
box(2.24,2.03,.78,.66,1.09,.11,wood,.025)
box(2.24,2.03,.659,.585,.943,.159,wood,.016)
box(1.942,2.03,.66,.022,.855,.111,tan,.01)
oval(1.91,2.03,.66,.056,.086,.045,gold)
box(2.24,2.03,.21,.55,.94,.065,wood,.015)
for h in [.29,.395]:box(2.19,2.03,h,.44,.59,.102,cream,.044)
bowl(2.19,2.03,.83,.49,.55,.19,cream)
box(2.48,2.03,1,.045,.05,.38,gold,.02)
box(2.39,2.03,1.18,.22,.05,.05,gold,.02)
oval(2.54,2.03,1.65,.085,.76,.91,gold)
oval(2.51,2.03,1.65,.078,.69,.84,mirror)
# Sconce over the basin.
oval(2.56,2.03,2.36,.093,.19,.19,gold)
tube([(2.56,2.03,2.36)]+[(2.384+.157*math.cos(t*math.pi/14),2.03,2.36+.163*math.sin(t*math.pi/14)) for t in range(15)]+[(2.227,2.03,2.31)],.023,gold)
oval(2.227,2.03,2.32,.1,.1,.11,gold)
bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=.167,radius2=.066,depth=.156,location=(2.227,-2.03,2.218))
bpy.context.object.data.materials.append(bulb)
oval(2.227,2.03,2.145,.15,.15,.112,bulb)
tube([(2.227+.166*math.cos(t*math.pi/16),2.03+.166*math.sin(t*math.pi/16),2.14) for t in range(32)],.009,gold,True)
# Toilet, woven mat and potted fern.
box(.17,3.76,.59,.28,.54,.69,cream,.06)
box(.17,3.76,.95,.32,.57,.065,ivory,.025)
oval(.31,3.57,.83,.07,.07,.07,gold)
box(.44,3.76,.21,.45,.42,.4,cream,.12)
oval(.54,3.76,.39,.73,.56,.34,cream)
oval(.55,3.76,.55,.71,.57,.11,ivory)
oval(.55,3.76,.60,.70,.56,.085,cream)
# Concentric sewn reed coils with rounded corners.
box(1.11,2.06,.026,.65,.99,.033,reeds,.016)
for i in range(10):
    def rounded(v):
        return math.copysign(abs(v)**.46,v)
    points=[]
    for t in range(64):
        a=math.pi*t/32
        points.append((1.11+(.404-i*.04)*rounded(math.cos(a)),2.06+(.57-i*.04)*rounded(math.sin(a)),.052+.003*math.sin(18*a)))
    tube(points,.023,reeds if i in (0,2,8) else tan,True)
bowl(.39,2.29,.01,.37,.37,.33,wood)
for i in range(12):
    a=i*math.pi/6
    leaf=oval(.39+.135*math.cos(a),2.29+.135*math.sin(a),.45+.055*(i%3),.14,.09,.46,green if i%2 else mint)
    leaf.rotation_euler=(0,.85,-a)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
# Soft contact falloff on the tile surface, neutral at the centre of the room.
obj=bpy.context.object
colors=obj.data.color_attributes.new(name='AO',type='BYTE_COLOR',domain='POINT')
def occlusion(x,z,h):
    def contact(cx,cz,w,d,r):
        dx=max(0,abs(x-cx)-w/2)
        dz=max(0,abs(z-cz)-d/2)
        return math.exp(-(dx**2+dz**2)/r**2)
    if h<.013:
        a=max(contact(1,.72,1.37,.73,.23),contact(.44,3.76,.42,.36,.2),contact(.39,2.29,.29,.29,.17),
              .74*contact(2.24,2.03,.55,.85,.18),.45*contact(1.11,2.06,.73,1.02,.115))
        return (1-.56*a)*(1-.38*math.exp(-min(x,z,2.6-x)**2/.19**2))
    return 1-.34*math.exp(-max(0,h)/.19)
for v in obj.data.vertices:
    a=occlusion(v.co.x,-v.co.y,v.co.z)
    colors.data[v.index].color=(a,a**1.2,a**1.4,1)
obj.data.color_attributes.active_color=colors
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).with_name('bath-light.glb')),export_format='GLB',export_texcoords=False,export_vertex_color='ACTIVE')

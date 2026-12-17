"""Build the textile and frame set plus a separate sliding bathroom door."""
import bpy, math
from pathlib import Path
base = Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)

def paint(name, color, glow=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    rgb=tuple((i/255)**2.2 for i in bytes.fromhex(color))+(1,)
    bs.inputs['Base Color'].default_value=rgb
    bs.inputs['Emission Color'].default_value=rgb
    bs.inputs['Emission Strength'].default_value=glow
    return m

oak=paint('Oiled oak','99562e')
gold=paint('Honey brass','e6a048')
cream=paint('Flax','ffdfa4')
blue=paint('Delft','304e73')
clay=paint('Madder','ad4821')
sage=paint('Eucalyptus','567260')
glass=paint('Frosted amber','ffe2a0',.26)
paper=paint('Warm lampshade','ffba53',1.6)
ink=paint('Art prints','ffffff')
nodes=ink.node_tree
image=nodes.nodes.new('ShaderNodeTexImage')
image.image=bpy.data.images.load(str(base/'art.png'))
nodes.links.new(image.outputs[0],nodes.nodes.get('Principled BSDF').inputs['Base Color'])

rabbit=ink.copy()
rabbit.name='Mint bunny'
rabbit.node_tree.nodes.get(image.name).image=bpy.data.images.load(str(base/'bunny.png'))

def box(x,z,h,w,d,t,mat,r=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,h))
    obj=bpy.context.object
    obj.dimensions=(w,d,t)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if r:
        mod=obj.modifiers.new('Edge','BEVEL')
        mod.width=r
        mod.segments=3
    obj.data.materials.append(mat)
    return obj

def export(name):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.export_scene.gltf(filepath=str(base/(name+'.glb')),export_format='GLB')
    bpy.ops.object.delete()

# Door local origin sits at the middle of the threshold.
box(0,0,1.075,.054,1.32,2.15,sage,.012)
for side in [-1,1]:
    box(side*.031,0,1.51,.016,1.14,1.06,glass,.007)
    for y in [-.19,.19]:
        box(side*.048,y,1.51,.033,.033,1.09,sage)
    box(side*.048,0,1.57,.032,1.16,.04,sage)
    box(side*.035,0,.49,.018,1.11,.73,oak,.009)
    for i in range(7):
        box(side*.053,(i-3)*.15,.49,.021,.142,.66,sage,.007)
    box(side*.068,.51,.94,.039,.05,.24,gold,.015)
export('pocket')

def art(x,z,h,w,d,col,row,vertical=False):
    mesh=bpy.data.meshes.new('Print')
    points=[(-1,-1),(1,-1),(1,1),(-1,1)]
    coords=[(x+a*w/2,-z,h+b*d/2) if vertical else (x+a*w/2,-z+b*d/2,h) for a,b in points]
    mesh.from_pydata(coords,[],[(0,1,2,3)])
    layer=mesh.uv_layers.new()
    for i,(a,b) in enumerate(points):
        layer.data[i].uv=((col+.5)*.5+a*.245,(row+.5)*.5+b*.245)
    obj=bpy.data.objects.new('Print',mesh)
    bpy.context.collection.objects.link(obj)
    if col==2:
        for i,(a,b) in enumerate(points):
            layer.data[i].uv=(.5+a*.495,.5+b*.495)
    mesh.materials.append(rabbit if col==2 else ink)

def mat(x,z,w,d,col,direction):
    border=[clay,blue,sage][col]
    box(x,z,.017,w,d,.026,border,.012)
    art(x,z,.032,w-.025,d-.025,col,1)
    for sign in [-1,1]:
        for i in range(17):
            box(x+sign*(w/2+.025),z+d*(i-8)/18,.018,.067,.025,.012,cream)
    # Stitched chevron on the leading edge of the rug.
    dx,dz=direction
    for sign in [-1,1]:
        for height,thick,fabric in [(.037,.069,border),(.043,.036,cream)]:
            arm=box(x+dx*(w*.405)-dz*sign*.041,z+dz*(d*.405)+dx*sign*.041,height,.122,thick,.006,fabric)
            arm.rotation_euler.z=math.atan2(-dz,dx)+sign*.78
mat(49,-59.83,.75,.65,0,(0,1))
mat(52.4,-61.64,.70,.74,1,(1,0))
mat(47.10,-60.08,.65,.64,2,(-1,0))
for x,y,w,h,col in [(47.09,1.67,.68,.8,0),(51.11,1.87,.85,.58,1)]:
    box(x,-64.66,y,w,.063,h,oak,.021)
    box(x,-64.622,y,w-.061,.014,h-.061,cream)
    art(x,-64.612,y,w-.136,h-.136,col,0,True)
box(46.5,-59.41,1.13,.16,.13,2.26,oak,.018)
box(46.5,-60.1,2.22,.2,1.55,.145,oak,.016)
box(46.5,-60.1,2.3,.23,1.61,.055,gold,.01)
# Small warm lamp at the dresser.
for h,r1,r2,depth,material in [(.91,.124,.11,.043,oak),(1.04,.077,.036,.24,gold),(1.26,.18,.108,.23,paper),(1.14,.185,.186,.018,gold)]:
    bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=r1,radius2=r2,depth=depth,location=(46.85,64.26,h))
    bpy.context.object.data.materials.append(material)
export('atelier')

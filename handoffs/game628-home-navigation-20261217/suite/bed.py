"""Original pine single bed, +X head, metre units."""
import bpy
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)

def paint(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = tuple((c/255)**2.2 for c in rgb)+(1,)
    mat.roughness = .83
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Roughness'].default_value=mat.roughness
    return mat

pine = paint('Honey pine', (179,114,61))
edge = paint('Oiled trim',(215,152,83))
linen = paint('Oatmeal linen',(250,225,181))
cream = paint('Cotton',(255,245,218))
green = paint('Sage quilt',(127,160,114))
stripe = paint('Woven stripe',(172,191,139))
gold = paint('Butter piping',(242,192,101))

def cushion(name, pos, size, radius, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    mod=obj.modifiers.new('Roundover','BEVEL')
    mod.width=radius
    mod.segments=4
    mod.harden_normals=True
    return obj

for side in [-1,1]:
    for end in [-1,1]:
        h=.86 if end==1 else .46
        cushion('Post',(.934*end,.448*side,h/2),(.099,.099,h),.022,pine)
        cushion('Cap',(.934*end,.448*side,h),(.119,.119,.047),.02,edge)
    cushion('Rail',(0,.44*side,.252),(1.84,.085,.17),.023,pine)
cushion('Headboard',(.94,0,.51),(.077,.88,.55),.032,pine)
cushion('Inset',(.897,0,.608),(.024,.765,.25),.012,edge)
cushion('Crown',(.94,0,.79),(.113,.87,.066),.027,edge)
cushion('Footboard',(-.94,0,.29),(.082,.86,.24),.027,pine)
cushion('Mattress',(0,0,.37),(1.82,.915,.205),.084,linen)
cushion('Duvet',(-.274,0,.489),(1.30,.97,.164),.079,green)
cushion('Turnback',(.299,0,.542),(.206,.97,.12),.051,cream)
cushion('Fold seam',(.209,0,.58),(.023,.899,.031),.01,gold)
for i in range(9):
    for j in range(7):
        fabric = [green, stripe, linen][i%2+j%2]
        if fabric != green:
            cushion('Gingham',(-.795+i*.12,-.36+j*.12,.571),(.1201,.1201,.003),.001,fabric)
for x in [-.934,.934]:
    for y in [-.448,.448]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=.057,location=(x,y,.924 if x>0 else .524))
        bpy.context.object.data.materials.append(gold)
cushion('Pillow',(.644,0,.55),(.431,.74,.184),.09,cream).rotation_euler.y=-.14
cushion('Small pillow',(.532,.197,.68),(.222,.326,.169),.075,gold).rotation_euler.y=-.38
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).with_name('pine-bed.glb')),export_format='GLB')

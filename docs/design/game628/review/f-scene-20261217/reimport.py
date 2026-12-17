"""Inspect the exact GLBs in Blender after assembly."""
import bpy,json,sys
from pathlib import Path
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:]
site=Path(args[0])
out=Path(__file__).parent/'evidence'/'models'
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=5
s.world=bpy.data.worlds.new('Matte neutral')
s.world.use_nodes=True
s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.78,.78,.78,1)
bpy.ops.object.light_add(type='SUN')
bpy.context.object.rotation_euler=(.63,-.37,-.4)
bpy.context.object.data.energy=2.3
bpy.ops.object.camera_add()
cam=bpy.context.object
s.camera=cam
cam.data.type='ORTHO'
s.render.resolution_x=840
s.render.resolution_y=560
report={}
for key,aim,scale in [('f-bakery-bell',(0,-.08,0),.62),('baked-f-bakery-pantry',(1.8,0,1.17),4.72),('baked-k-bakery-rear-rustic-round-v1r2',(0,0,0),.46),('f-street-leaves',(0,0,5.78),7.1)]:
    if len(args)>1 and key not in args[1:]:continue
    bpy.ops.import_scene.gltf(filepath=str(site/'art'/'f-scene'/(key+'.glb')))
    models=list(bpy.context.selected_objects)
    meshes=[o for o in models if o.type=='MESH']
    assert meshes
    assert all(not obj.data.validate() for obj in meshes)
    report[key]=sum(len(o.data.polygons) for o in meshes)
    for side,pos in [('above',(2,-5,2.4)),('under',(-2,-5,-1.4))]:
        view=Vector(pos)
        cam.location=Vector(aim)+view
        cam.rotation_euler=(-view).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale=scale
        s.render.filepath=str(out/(key+'-'+side+'.png'))
        bpy.ops.render.render(write_still=True)
    for o in meshes:o.hide_render=True
(out/('report-'+site.name+'.json')).write_text(json.dumps(report,indent=2))

"""One batched border mesh. World coordinates in metres, no navigation geometry."""
from pathlib import Path
import bpy,random,math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(628)
vertices=[]
faces=[]
colors=[]
def petal(center,angle,length,width,lift,color):
    x,y,z=center
    start=Vector((x,-z,y))
    axis=Vector((math.cos(angle)*length,math.sin(angle)*length,lift))
    side=Vector((-math.sin(angle)*width,math.cos(angle)*width,0))
    i=len(vertices)
    vertices.extend([start,start+axis*.42+side,start+axis,start+axis*.42-side,start+axis*.45+Vector((0,0,width*.55))])
    for n in range(4):
        faces.append((i+n,i+(n+1)%4,i+4))
        colors.append(color)
def bunch(x,y,z,r):
    for j in range(45):
        a=rng.random()*math.tau
        s=rng.random()
        point=(x+r*math.cos(a)*s,y+r*(1-s*.65)+rng.uniform(-.1,.1),z+r*math.sin(a)*s)
        petal(point,-a,r*.40,r*.16,rng.uniform(-.16,.14),rng.choice([0,1,2] if s>.5 else [1,2,3]))
def flower(x,y,z,c):
    for j in range(6):
        petal((x,y,z),j*math.pi/3,.085,.037,.042,c)
    petal((x-.03,y+.045,z),0,.065,.03,.012,3)
for i in range(16):
    bunch(53.86+i*.32,1.15+math.sin(i)*.12,-65.18,.68)
for i in range(14):
    bunch(58.30,1.10+.10*math.sin(i),-64.94+.43*i,.65)
for i in range(9):
    bunch(54.93+i*.20,2.07,-63.71+.23*math.sin(i),.25)
for i in range(27):
    flower(rng.uniform(54.88,56.62),rng.uniform(2.19,2.32),rng.uniform(-64.07,-63.42),rng.choice([4,5,6]))
for i in range(38):
    flower(56.64+rng.random()*.83,.49+rng.random()*.09,rng.choice([-62.51,-60.24])+rng.uniform(-.24,.24),rng.choice([4,5,6]))
for x in [44.1,44.6,45.1,45.6,46.4,47,47.5,50.6,51.1,51.7,52.2]:
    bunch(x,-.09,-58.93,.36)
    for i in range(4):flower(x+rng.uniform(-.25,.25),.22,-58.84+rng.random()*.22,rng.choice([4,5,6]))
mesh=bpy.data.meshes.new('Cottage border')
mesh.from_pydata(vertices,[],faces)
obj=bpy.data.objects.new('Cottage border',mesh)
bpy.context.collection.objects.link(obj)
for rgb in ['4f743f','85a33c','c0bf44','ffc243','fff1d3','e68667','ab86c4']:
    mat=bpy.data.materials.new(rgb)
    mat.use_nodes=True
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=tuple((c/255)**2.2 for c in bytes.fromhex(rgb))+(1,)
    mesh.materials.append(mat)
for p,c in zip(mesh.polygons,colors):p.material_index=c
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).with_name('yard.glb')),export_format='GLB')

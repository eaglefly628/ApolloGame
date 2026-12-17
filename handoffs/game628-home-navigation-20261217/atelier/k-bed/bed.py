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

from math import sin,cos,pi,copysign
brass=paint('Brass',(246,175,61))
shader=brass.node_tree.nodes.get('Principled BSDF')
shader.inputs['Metallic'].default_value=.33
shader.inputs['Roughness'].default_value=.32

def round_post(x,y,z,r,h,mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=18,radius=r,depth=h,location=(x,y,z))
    obj=bpy.context.object
    obj.data.materials.append(mat)
    for p in obj.data.polygons:p.use_smooth=len(p.vertices)==4

def ball(x,y,z,r):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=r,location=(x,y,z))
    obj=bpy.context.object
    obj.data.materials.append(brass)
    for p in obj.data.polygons:p.use_smooth=True

for sign in [-1,1]:
    for end in [-1,1]:
        h=.86 if end==1 else .46
        x,y=.934*end,.448*sign
        round_post(x,y,h/2,.048,h,pine)
        for z in [.045,.158,h-.046,h]:
            round_post(x,y,z,.055,.027,edge if z<h else brass)
        ball(x,y,h+.064,.057)
    cushion('Rail',(0,.44*sign,.213),(1.84,.085,.135),.016,pine)
    cushion('Piping',(0,.478*sign,.258),(1.83,.015,.022),.006,edge)
cushion('Headboard',(.94,0,.487),(.077,.88,.58),.032,pine)
cushion('Inset',(.897,0,.608),(.024,.765,.25),.012,edge)
cushion('Crown',(.94,0,.79),(.113,.87,.066),.027,edge)
cushion('Footboard',(-.94,0,.24),(.082,.86,.19),.027,pine)
cushion('Mattress',(0,0,.36),(1.82,.915,.205),.084,linen)

def surface(name,points,faces,materials,picks):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(points,[],faces)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    for m in materials:mesh.materials.append(m)
    for poly,pick in zip(mesh.polygons,picks):
        poly.material_index=pick
        poly.use_smooth=True
    mesh.update()
    return obj

# Sample arc length from the crown over the roll and down the hem.
def drape(name,start,width,columns,offset,materials):
    points,faces,picks=[],[],[]
    nu,nv=columns*4,60
    for i in range(nu+1):
        u=i/nu
        for j in range(nv+1):
            x=start+width*u
            v=j/nv
            s=abs(v-.5)*1.53
            a=min(1.57,max(0,(s-.378)/.111))
            y=min(s,.378)+.111*sin(a)
            h=.537+.111*(cos(a)-1)-max(0,s-.552)
            if s<.378:h+=.017*(1-(s/.378)**2)
            roll=offset+.005*sin(19*x+4*s)+.003*sin(39*x+7*s)+.002*cos(31*s)
            roll+=.005*(sin(pi*i/4)*sin(pi*j/4))**2
            roll-=.019*max(0,1-min(u,1-u)*columns*2)**2
            y+=sin(a)*(roll-.035 if name=="Turnback" else roll)
            h+=cos(a)*roll+.014*sin(17*x+2)*max(0,s-.48)*3
            if name=='Quilt':
                h-=.171*max(0,1-u*12)**2*(1-.8*sin(a))
                x-=.012*sin(a)
            else:
                x+=.009*sin(s*11)+.006*cos(22*s)
            points.append((x,copysign(y,v-.5),h))
            if i and j:
                k=len(points)-1
                faces.append((k-nv-2,k-1,k,k-nv-1))
                if name=='Quilt':
                    picks.append(((i-1)//4)%2+((j-1)//4)%2)
                else:
                    picks.append(int(i==2))
    obj=surface(name,points,faces,materials,picks)
    mod=obj.modifiers.new('Rolled hem','SOLIDIFY')
    mod.thickness=.015 if name=='Quilt' else .026

drape('Quilt',-.923,1.277,11,0,[green,stripe,linen])
drape('Turnback',.19,.206,2,.038,[cream,linen])

def pillow(name,center,scale,angle,fabric):
    points,faces,picks=[],[],[]
    def soft(x):return copysign(abs(x)**.57,x)
    for i in range(17):
        a=pi*(i/16-.5)
        for j in range(28):
            b=2*pi*j/28
            x=scale[0]*soft(cos(a))*soft(cos(b))
            y=scale[1]*soft(cos(a))*soft(sin(b))
            z=scale[2]*soft(sin(a))*(1+.037*cos(5*b))
            points.append((x,y,z))
            if i:
                k=i*28+j
                nxt=i*28+(j+1)%28
                faces.append((k-28,nxt-28,nxt,k))
                picks.append(1 if i==8 else 0)
    obj=surface(name,points,faces,[fabric,linen],picks)
    obj.location=center
    obj.rotation_euler.y=angle
pillow('Pillow',(.661,0,.569),(.217,.398,.108),-.26,cream)
pillow('Butter cushion',(.56,.14,.708),(.157,.176,.092),-.72,gold)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
print('Dimensions:',tuple(bpy.context.object.dimensions))
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).with_name('pine-bed.glb')),export_format='GLB')

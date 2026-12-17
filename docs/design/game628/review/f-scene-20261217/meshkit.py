"""Editable metre-scale kit. Connections specified in SEAMS.md. All coordinates Y up."""
from math import sin,cos,pi,sqrt,tau
from random import Random
import struct,json
from functools import lru_cache
import numpy as np

iron='31433f'; brass='d9a450'; oak='a45a2e'; walnut='613626'; maple='d3914e'; ivory='ffe6b2'; milk='fff3d4'
greens=['5c8838','86ab3d','b5c644','406632','78932b']; roses=['ff997c','ffbd35','fff5da','ee635e']
blue='326b80';red='b73d30';jade='437864'
@lru_cache(None)
def rgb(c):return tuple(int(c[i:i+2],16) for i in (0,2,4))
def shade(c,s):return ''.join('%02x'%max(0,min(255,round(i*s))) for i in rgb(c))
@lru_cache(None)
def linear(c):
 return tuple(((i/255+.055)/1.055)**2.4 if i>10 else i/3294.6 for i in rgb(c))
def sub(a,b):return tuple(i-j for i,j in zip(a,b))
def cross(a,b):
 x,y,z=a;u,v,w=b;return y*w-z*v,z*u-x*w,x*v-y*u
def unit(a):
 m=sqrt(sum(i*i for i in a))
 assert m>1e-10,a
 return tuple(i/m for i in a)
class Kit:
 def __init__(self,name):
  self.name=name; self.layers={};self.r=Random(name)

 def face(self,points,c,layer='paint'):
  vs,ix=self.layers.setdefault(layer,([],[]))
  a,b,d=points[:3]; n=unit(cross(sub(b,a),sub(d,a))); start=len(vs)
  for p,uv in zip(points,[(0,1),(1,1),(1,0),(0,0)]):
   vs.append((*p,*n,*linear(c),*uv))
  for j in range(2,len(points)):ix.extend((start,start+j-1,start+j))

 def box(self,x,y,z,w,h,d,c,theta=0,tilt=0):
  a,b=cos(theta),sin(theta);ct,st=cos(tilt),sin(tilt)
  pts=[]
  for i in range(8):
   l=w*(bool(i&1)-.5);v=h*(bool(i&2)-.5);u=d*(bool(i&4)-.5)
   t=ct*u+st*v
   pts.append((x+a*l+b*t,y+ct*v-st*u,z-b*l+a*t))
  for face in [(4,5,7,6),(1,0,2,3),(2,6,7,3),(0,1,5,4),(0,4,6,2),(5,1,3,7)]:
   self.face([pts[k] for k in face],c)

 def rod(self,A,B,r,c,t=None,s=8,layer='paint'):
  axis=unit(sub(B,A));u=unit(cross(axis,(1,0,0) if abs(axis[0])<.92 else (0,0,1)));v=cross(axis,u)
  def ring(P,R):
   return [tuple(P[j]+R*(u[j]*cos(i*tau/s)+v[j]*sin(i*tau/s)) for j in range(3)) for i in range(s)]
  a=ring(A,r); b=ring(B,t if t!=None else r)
  for i in range(s):
   self.face([a[i-1],a[i],b[i],b[i-1]],c,layer)
   if i>1:
    self.face([a[0],a[i],a[i-1]],c,layer)
    self.face([b[0],b[i-1],b[i]],c,layer)

 def cyl(self,x,y,z,r,h,c,t=None,s=10,layer='paint'):
  self.rod((x,y,z),(x,y+h,z),r,c,t,s,layer)

 def gem(self,x,y,z,w,h,d,c,s=5,layer='paint'):
  pts=[(x+w*cos(i*tau/s),y,z+d*sin(i*tau/s)) for i in range(s)]
  for i in range(s):
   self.face([pts[i],pts[i-1],(x,y+h,z)],c,layer);self.face([pts[i-1],pts[i],(x,y-h,z)],c,layer)

 def glb(self):
  data=bytearray();prims=[];views=[];acc=[];mats=[]
  g=dict(asset=dict(version="2.0",generator="Apollo Game628 / street life"),scene=0,scenes=[dict(nodes=[0])],
    nodes=[dict(mesh=0,name=self.name)],meshes=[dict(name=self.name,primitives=prims)],
    buffers=[dict(byteLength=0)],bufferViews=views,accessors=acc,materials=mats)
  def view(raw):
   views.append(dict(buffer=0,byteOffset=len(data),byteLength=len(raw)))
   data.extend(raw);data.extend(b'\0'*(-len(data)%4));return len(views)-1
  def attr(a,t='VEC3',component=5126):
   item=dict(bufferView=view(a.tobytes()),componentType=component,count=len(a),type=t)
   if t=='VEC3':item.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
   acc.append(item);return len(acc)-1
  for name,(verts,indices) in self.layers.items():
   a=np.array(verts,dtype='<f4');assert np.isfinite(a).all()
   mat=dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(roughnessFactor=.79,metallicFactor=0))
   attrs=dict(POSITION=attr(a[:,:3]),NORMAL=attr(a[:,3:6]),COLOR_0=attr(a[:,6:9]))
   ix=np.array(indices,dtype='<u4')
   prims.append(dict(attributes=attrs,indices=attr(ix,'SCALAR',5125),material=len(mats)))
   mats.append(mat)
  g['buffers'][0]['byteLength']=len(data);j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
  return struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(data),len(j),b'JSON')+j+struct.pack('<I4s',len(data),b'BIN\0')+data

 def flowers(self,x,y,z,w,n,c=None,trail=0,limit=9):
  r=self.r;g=self.gem
  for i in range(n):
   p=x+w*((i+.5)/n-.5);v=r.uniform(.07,.155);t=z+r.uniform(-.04,.04)
   g(p,y+v*.55,t,w/n*.98,v,.12,r.choice(greens))
   g(p+.018,y+v*.99,t+.057,.08,v*.77,.064,r.choice(greens))
   if i%3!=0:
    hue=c or r.choice(roses)
    for j in range(5):
     g(p+.034*cos(j*tau/5),y+v*1.52+.034*sin(j*tau/5),t+.09,.034,.039,.031,hue,5)
    g(p,y+v*1.54,t+.135,.024,.026,.021,'ffcb43')
  for i in range(trail):
   u=x+r.uniform(-.39,.39)*w; xx=u;yy=y+.05
   for j in range(r.randint(min(4,limit),limit)):
    v=u+.055*sin(j*.89);h=yy-.088
    self.rod((xx,yy,z+.12),(v,h,z+.12),.009,greens[0],s=4)
    g(v+(-1)**j*.048,h+.04,z+.126,.079,.068,.049,r.choice(greens),6)
    g(v-(-1)**j*.041,h+.073,z+.157,.061,.052,.042,r.choice(greens),5);xx=v;yy=h

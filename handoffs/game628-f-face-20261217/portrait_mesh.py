"""Bake Game628 portrait data in head-bone coordinates. No textures, skin or clip edits."""
import math
import numpy as np
from math import pi, sin, cos, sqrt

def unit(v):
    return v / np.maximum(1e-8,np.linalg.norm(v,axis=-1,keepdims=True))

def normals(pos,tri):
    a,b,c=pos[tri].transpose(1,0,2)
    n=np.zeros_like(pos)
    for j in range(3): np.add.at(n,tri[:,j],np.cross(b-a,c-a))
    return unit(n)

class Surface:
    def __init__(self):
        self.xyz=[];self.colors=[];self.faces=[];self.tint=[]
    def grid(self,rows,cols,point,loop=False,flip=False):
        first=len(self.xyz)
        for i in range(rows+1):
            for j in range(cols if loop else cols+1):
                p,c,*t=point(i/rows,j/cols)
                self.xyz.append(p);self.colors.append(c);self.tint.append(t[0] if t else 0)
        w=cols if loop else cols+1
        for i in range(rows):
            for j in range(cols):
                a=first+i*w+j;b=first+i*w+(j+1)%w
                for f in [(a,a+w,b),(b,a+w,b+w)]:
                    self.faces.append(f[::-1] if flip else f)
    def export(self):
        pos=np.array(self.xyz);tri=np.array(self.faces)
        return pos,tri,normals(pos,tri),np.array(self.colors)

def eye(kind,side):
    # Orient in the socket's mirrored space. Catchlights must share one light direction.
    s=Surface()
    def lid(x):
        a=max(.00001,1-abs(x)**(3.8 if kind=='square' else 2))
        f=a**dict(oval=.5,almond=.69,drop=.56,half=.52,wedge=.72,square=.39,diamond=.92)[kind]
        top,bot,tilt=dict(oval=(1,.98,0),almond=(1.155,1.055,.055),drop=(1,1,.24),
                         half=(.49,.91,0),wedge=(.72,.89,.35),square=(.91,.92,0),diamond=(1,1,.03))[kind]
        return tilt*x+top*(f if kind!='half' else f**.39),tilt*x-bot*f
    def xyz(x,y,z):
        return (x,y,.10-.54*x*x-.35*y*y+z)
    def white(t,v):
        x=sin((t-.5)*pi)*.999;u,l=lid(x)
        return xyz(x,l+(u-l)*v,0),np.array([1,.885,.743])*(1-.18*v**4-.08*x*x)
    s.grid(24,4,white)
    # Return the outside edges to the skin rather than leaving a floating decal in profile.
    for top in (0,1):
        def bevel(t,v):
            x=sin((t-.5)*pi)*.999;u,l=lid(x)
            y=u if top else l
            return xyz(x,y,-1.85*v),[.10,.046,.024] if top else [.56,.32,.18]
        s.grid(28,1,bevel,flip=not top)
    def rim(t,v):
        x=sin((t-.5)*pi)*.999;u,l=lid(x)
        k=(1-x*x)**.36
        return xyz(x,u+k*(v-.62)*.29,.19),[.066,.026,.016]
    s.grid(24,1,rim)
    def lower(t,v):
        x=(2*t-1)*.99;u,l=lid(x)
        return xyz(x,l+.061*(v-.48)*(1-x*x)**.38,.054),[.34,.151,.066]
    s.grid(28,1,lower)
    w=.598 if kind in ('almond','wedge','half') else .625
    def iris(t,v):
        x=w*(2*t-1)-.035;u,l=lid(x);k=sqrt(max(0,1-(2*t-1)**2))
        y=max(l+.013,-1.012*k)+v*(min(u-.05,1.072*k)-max(l+.013,-1.012*k))
        r=math.hypot((x+.035)/w,y/.96)
        edge=np.clip((r-.825)*7,0,1)
        pupil=np.clip((.58-math.hypot((x+.035)/w,(y-.18)/1.06))*10,0,1)
        return xyz(x,y,.112),[.046,.017,.011],(1-edge)*(1-pupil)*(.27+.73*min(1,max(0,-y+.14)))
    s.grid(20,12,iris)
    for x0,y0,rx,ry,c in [(-side*.18,.225,.129,.17,[1,1,.98]),(side*.21,-.34,.052,.073,[1,.74,.39])]:
        def gleam(t,v):
            x=x0+rx*t*cos(v*2*pi);y=y0+ry*t*sin(v*2*pi)
            return xyz(x,y,.25),c
        first=len(s.xyz)
        for r,i in [(0,0)]+[(1,i) for i in range(14)]:
            q,col=gleam(r,i/14)
            s.xyz.append(q);s.colors.append(col);s.tint.append(0)
        for i in range(14):s.faces.append((first,first+1+i,first+1+(i+1)%14))
    pos,tri,n,colors=s.export()
    # Discard the zero-area triangles where the iris grid converges at its two poles.
    u,v,w=pos[tri].transpose(1,0,2)
    tri=tri[np.linalg.norm(np.cross(v-u,w-u),axis=1)>1e-12]
    n=unit(np.column_stack([pos[:,0]*.14,pos[:,1]*.11,np.ones(len(pos))]))
    palettes=[]
    for tint in [[.37,.133,.028],[.62,.26,.068],[.114,.425,.78],[.093,.42,.24]]:
        k=np.array(s.tint)[:,None]
        palettes.append(colors*(1-k)+k*tint)
    return pos,tri,n,palettes

def brow():
    s=Surface()
    def arc(t,v):
        x=2*t-1;h=(1-.30*x)*max(.01,1-x*x)**.53
        return (x,.73-1.13*x*x-.12*x+.39*h*(2*v-1),.14-.18*x*x),[1,1,1]
    s.grid(24,2,arc)
    return s.export()

def head(bank):
    raw=np.frombuffer(bank,'<f4').reshape(12,2,276,3).astype(float)
    # Shared topology for every morph. Split face triangles, relax along sharp
    # corners only, keeping the original central facial plane beneath the eyes.
    base=raw[0,0]
    _,ids,rev=np.unique(base.round(6),axis=0,return_index=True,return_inverse=True)
    tri=rev.reshape(-1,3)
    edges={};adj=[set() for _ in ids]
    for a,b,c in tri:
        for x,y in [(a,b),(b,c),(c,a)]:
            key=tuple(sorted((x,y)))
            edges.setdefault(key,len(ids)+len(edges));adj[x].add(y);adj[y].add(x)
    def mid(a,b):return edges[tuple(sorted((a,b)))]
    faces=[]
    for a,b,c in tri:
        d,e,f=mid(a,b),mid(b,c),mid(c,a)
        faces.extend([(a,d,f),(d,b,e),(f,e,c),(d,e,f)])
    faces=np.array(faces)
    rings=[set() for _ in range(len(ids)+len(edges))]
    for a,b,c in faces:
        rings[a].update([b,c]);rings[b].update([a,c]);rings[c].update([a,b])
    pairs={tuple(sorted((a,b))):None for a,b,c in faces for a,b in [(a,b),(b,c),(c,a)]}
    for j,k in enumerate(pairs):pairs[k]=len(rings)+j
    more=[]
    for a,b,c in faces:
        d,e,f=[pairs[tuple(sorted(x))] for x in [(a,b),(b,c),(c,a)]]
        more.extend([(a,d,f),(d,b,e),(f,e,c),(d,e,f)])
    faces=np.array(more)
    out=[]
    for i in range(12):
        p=(base+(raw[i,0] if i else 0))[ids]
        corners=[]
        for j,pt in enumerate(p):
            near=p[list(adj[j])]-pt
            delta=np.mean(near/np.maximum(np.linalg.norm(near,axis=1,keepdims=True),.001),axis=0)
            corners.append(pt+delta*np.array([.018,.018,.012]))
        pts=np.vstack([corners,[(p[a]+p[b])/2 for a,b in edges]])
        # Ease the silhouette at the jaw without pulling in the feature plane.
        original=pts.copy()
        for j,neighbours in enumerate(rings):
            diff=original[list(neighbours)]-original[j]
            delta=unit(diff).mean(axis=0)
            pts[j]+=delta*np.array([.021,.022,.009])
        pts=np.vstack([pts,[(pts[a]+pts[b])*.5 for a,b in pairs]])
        x,y,z=pts.T
        # Support the existing smile in the steep indoor camera. Preserve the
        # feature plane at eye level and blend gently into the underside.
        if i<8:
            center=np.exp(-(x/.123)**2)
            low=np.clip((-y-.047)/.061,0,1)
            front=np.clip((z-.055)/.133,0,1)
            pts[:,1]-=.044*center*low*front
            pts[:,2]+=.009*center*low*front
        n=normals(pts,faces)
        smooth=unit(pts*np.array([3.8,5,5]))
        n=unit(n*.17+smooth*.83)
        out.append((pts,n))
    x,y,z=out[0][0].T
    warmth=np.exp(-((abs(x)-.133)/.09)**2-((y+.048)/.076)**2)*np.clip(z/.14,0,1)
    color=np.column_stack([np.ones(len(x)),1-.39*warmth,1-.20*warmth])
    return faces,color,out

def hair():
    s=Surface()
    def cap(t,v):
        a=v*2*pi
        phi=.004+t*(2.02-.863*max(0,cos(a))**2)
        r=sin(phi)
        return (35*r*sin(a),14+25*cos(phi),30*r*cos(a)-2),np.array([1,.965,.92])*(1-.19*t**3-.044*sin(12*a+3*t)**2*t)
    s.grid(16,48,cap,True)
    def sweep(control,rows=28):
        p=np.array(control,float)
        def path(t):
            u=t*(len(p)-1);i=min(len(p)-2,int(u));x=u-i
            a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
            return b+.5*x*(c-a+x*(2*a-5*b+4*c-d+x*(3*(b-c)+d-a)))
        def wave(t,v):
            x,y,z,w,d,k=path(t);a=v*2*pi
            dx,dy=path(min(1,t+.001))[:2]-path(max(0,t-.001))[:2]
            h=math.hypot(dx,dy)
            ridge=.028*cos(a*4+.6*t)
            w*=1+ridge;d*=1+ridge
            tint=.945+.052*cos(a*4+.6*t)-.16*t**3
            return (x+w*dy/h*cos(a),y-w*dx/h*cos(a),z+d*sin(a)),np.array([1,.955,.89])*tint*k
        s.grid(round(rows*.75),18,wave,True)
    sweep([[5,30,13,1,1,1],[0,30,19,7,5,1],[-8,26,23,7.25,5,1],[-17,21,23,6,5,1],[-25,18,21,5,5,.97],[-30,22,10,.3,.4,.94]])
    sweep([[2,29,16,.5,.6,.92],[9,29,20,6.4,5,1],[17,25,22,6.6,5,1],[24,18,18,6,6,1],[29,13,10,.3,.4,.92]])
    for sign in [-1,1]:
        # Broad waves around the temple, ending well above the shoulder.
        sweep([[sign*16,28,-6,.3,.3,.96],[sign*27,22,-6,7,12,1],[sign*32,12,-5,6,14,.97],[sign*32,3,-6,5,13,.96],[sign*33,-6,-9,5,10,.96],[sign*29,-14,-12,.4,.4,.91]],24)
        sweep([[sign*21,25,-11,.25,.25,1],[sign*30,15,-18,6,10,.95],[sign*32,6,-18,5,10,.97],[sign*30,-4,-19,6,10,.93],[sign*31,-12,-19,3,7,.91],[sign*27,-15,-18,.3,.3,.90]],24)
        sweep([[sign*14,28,9,.4,.4,.92],[sign*25,21,13,6,9,.96],[sign*29,13,14,5,9,.97],[sign*27,4,17,4.9,7,.99],[sign*26,-9,19,2,3,.94]],20)
    return s.export()

def crown():
    # Keep the existing transforms of the other styles, recede above the forehead.
    s=Surface()
    def point(t,v):
        a=v*2*pi
        phi=.001+t*(1.727-.45*max(0,cos(a))**2)
        return (sin(phi)*sin(a),cos(phi),sin(phi)*cos(a)),[1,1,1]
    s.grid(10,28,point,True)
    return s.export()

def paired_eye(rx,ry):
    # Legacy open-eye meshes are bilateral, in head units.
    pos,faces,n,palette=eye('oval',1)
    p2,f2,n2,c2=eye('oval',-1)
    scale=[rx,ry,.86]
    return (np.vstack([pos*scale+[12.21,6.16,24.76],p2*[-rx,ry,.86]+[-12.21,6.16,24.76]]),
            np.vstack([faces,f2[:,::-1]+len(pos)]),np.vstack([n,n2*[-1,1,1]]),
            [np.vstack([a,b]) for a,b in zip(palette,c2)])

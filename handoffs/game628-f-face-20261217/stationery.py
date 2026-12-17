"""Generate light paper stock and twelve icons from the model silhouettes."""
from PIL import Image, ImageDraw
from io import BytesIO
import numpy as np

def png(im):
    stream=BytesIO()
    im.save(stream,format='PNG',optimize=True)
    return stream.getvalue()

def hull(points):
    ps=sorted(set(map(tuple,points)))
    def cross(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    def side(sequence):
        out=[]
        for p in sequence:
            while len(out)>1 and cross(out[-2],out[-1],p)<=0:out.pop()
            out.append(p)
        return out
    return np.array(side(ps)[:-1]+side(reversed(ps))[:-1])

def icons(shapes):
    for i,(shape,_) in enumerate(shapes):
        contour=hull(np.round(shape[:,:2],5))
        contour=np.stack([48+contour[:,0]*146,46-contour[:,1]*146],1)
        im=Image.new('RGBA',(96,96));d=ImageDraw.Draw(im)
        d.polygon(list(map(tuple,contour)),fill='#ffdfa3',outline='#633f47',width=3)
        for sign in (-1,1):
            # Ear locations follow the height of the widest cheek.
            idx=np.argmax(sign*contour[:,0]);x,y=contour[idx]
            x=(x+(sign*5))
            d.ellipse([x-5,y-8,x+5,y+8],fill='#ffd79a',outline='#633f47',width=2)
        d.arc((34,29,66,62),208,304,fill='#ffefc6',width=3)
        yield f'head-{i}.png',png(im)

def stock():
    gen=np.random.default_rng(628)
    y,x=np.mgrid[:256,:256]
    # Seamless fine grain with low-contrast pen drag.
    value=gen.normal(0,1.3,(256,256))+1.5*np.sin((x*8+y*13)*(2*np.pi/256))**7
    value+=1.5*np.sin((x*3-y*4)*(2*np.pi/256))
    color=np.clip(np.array([255,239,207])+value[:,:,None],0,255).astype(np.uint8)
    yield 'paper.png',png(Image.fromarray(color))
    # Binding marks independently applied by the existing panel skin.
    im=Image.new('RGBA',(210,42));d=ImageDraw.Draw(im)
    for x in (34,104,174):
        d.ellipse((x-12,15,x+12,40),fill='#834d43',outline='#643a45',width=2)
        d.arc((x-11,1,x+11,39),90,355,fill='#653e49',width=9)
        d.arc((x-11,1,x+11,39),95,350,fill='#c18a5d',width=5)
        d.arc((x-12,2,x+9,36),95,340,fill='#edc985',width=2)
    yield 'binding.png',png(im)

def stage():
    """Backdrop for the 3D studio only. Keep the reading area behind the face plain."""
    w,h=960,870
    x,y=np.meshgrid(np.linspace(0,1,w),np.linspace(0,1,h))
    glint=np.exp(-((x-.48)/.45)**2-((y-.4)/.55)**2)
    grain=np.random.default_rng(68).normal(0,1.3,(h,w))
    stroke=np.sin((x*35+y*51)*np.pi)**9
    rgb=np.array([245,223,178])+(glint[:,:,None]*[10,20,38])+grain[:,:,None]+1.5*stroke[:,:,None]
    im=Image.fromarray(np.clip(rgb,0,255).astype('uint8')).convert('RGBA')
    layer=Image.new('RGBA',im.size)
    draw=ImageDraw.Draw(layer)
    leaf=np.array([[0,-30],[8,-15],[18,-17],[15,-7],[29,1],[16,8],[14,16],[4,12],[0,32],[-5,12],[-14,16],[-16,8],[-29,1],[-15,-7],[-18,-17],[-8,-15]])
    rng=np.random.default_rng(621)
    for side in [-1,1]:
        for i in range(22):
            scale=rng.uniform(.55,1.65);theta=rng.uniform(-1.2,1.2)
            pos=np.array([w/2+side*rng.uniform(.34,.52)*w,rng.uniform(-.02,.31)*h])
            rot=np.array([[np.cos(theta),np.sin(theta)],[-np.sin(theta),np.cos(theta)]])
            points=(leaf*scale)@rot+pos
            draw.polygon(list(map(tuple,points)),fill=(113,95,153,int(rng.uniform(14,37))))
    im=Image.alpha_composite(im,layer)
    return png(im.convert('RGB'))

"""Local models and installations for F street and bakery."""
from math import cos,sin,pi
from meshkit import Kit

def bell():
    k=Kit('F bakery bell')
    k.box(0,0,-.17,.137,.294,.119,'85563a')
    k.rod((0,.107,-.16),(0,.107,.065),.021,'4f3342',s=8)
    k.rod((0,.107,.065),(0,.062,.163),.021,'4f3342',s=8)
    k.cyl(0,-.036,.163,.025,.103,'996445')
    k.cyl(0,-.09,.163,.057,.065,'d97530',.034,14)
    k.cyl(0,-.222,.163,.114,.137,'bf4e37',.056,14)
    k.cyl(0,-.238,.163,.118,.016,'f6ab41',s=14)
    k.cyl(0,-.239,.163,.087,.008,'58313b',s=14)
    k.cyl(0,-.267,.163,.015,.044,'83513c')
    k.gem(0,-.27,.163,.032,.027,.033,'e4ac4b',7)
    return k

def loaf():
    k=Kit('F scored bread')
    # Bottom is -0.09 m to match existing K loaf pivot, top scoring follows the dome.
    xs=[-.155,-.127,-.078,0,.078,.127,.155]
    angles=[i*pi/14 for i in range(15)]
    rings=[]
    for x in xs:
        s=(max(.08,1-(x/.161)**2))**.38
        rings.append([(x,-.067+.152*sin(a)*s,.118*cos(a)*s) for a in angles])
    for i in range(len(rings)-1):
        for j in range(14):
            a,b=rings[i:i+2]
            k.face([a[j],b[j],b[j+1],a[j+1]],['c67b28','d48228','da9135','e19738','e7a54c','f1ae57','efaa4b','f0ad59','e9a144','df9238','d9903c','d08536','cb7a32','b76529'][j])
        a,b=rings[i:i+2]
        k.face([a[0],a[-1],b[-1],b[0]],'af5d26')
    for i,sign in [(0,-1),(-1,1)]:
        for j in range(14):
            p=[rings[i][j],rings[i][j+1],(sign*.157,-.09,0)]
            k.face(p if i==0 else list(reversed(p)),'ba692c')
    for i in range(3):
        x=-.076+i*.064
        for a,b in zip(angles[4:10],angles[5:11]):
            def scar(t,off):
                u=x+.034*cos(t)+off
                slope=(max(.08,1-(u/.161)**2))**.38
                return u,-.067+.152*sin(t)*slope+.004,.119*cos(t)*slope
            k.face([scar(a,-.008),scar(a,.008),scar(b,.008),scar(b,-.008)],'ffce72')
    return k

def pantry():
    k=Kit('F bakery rear shelf details')
    for i,y in enumerate([.54,1.03,1.52]):
        # Each paper label sits in front of a surviving loaf, between the original shelf posts.
        for slot in [0,1,3,4,5] if i==0 else [0,2,3,5] if i==1 else [0,1,3,4]:
            xx=.50+.52*slot
            k.box(xx,y+.007,.263,.19,.047,.012,'63403c')
            k.box(xx,y+.006,.27,.167,.038,.008,'fbe6b3')
            k.box(xx-.031,y+.009,.276,.061,.008,.003,'7e4d48')
            k.box(xx+.056,y+.007,.276,.015,.016,.003,'b7563f')
    # Frieze rail meets the shelf uprights. Two lightweight sconces mount to the rail.
    k.box(1.8,1.855,-.018,3.63,.112,.383,'8a4d32')
    k.box(1.8,1.908,.162,3.69,.049,.055,'be7844')
    for x in [.04,3.55]:
        k.box(x,.963,-.053,.104,1.832,.118,'83462f')
    for x in [.31,1.63,2.89]:
        k.cyl(x,1.933,.05,.088,.217,'849671',.07,9)
        k.cyl(x,2.144,.05,.08,.031,'ad7148',s=9)
    k.flowers(3.28,2.0,.074,.42,7,'cf7bb0',1,4)
    k.cyl(3.28,1.93,.074,.075,.101,'a6573d',.123,9)
    return k

def crown():
    k=Kit('F cut leaves on existing canopy')
    r=k.r
    for cx,cy,cz in [(-1.76,5.46,.89),(-2.47,5.45,-.49),(-.43,5.93,.67),(.51,5.94,.57),(1.5,5.62,1.1),(2.55,5.53,-.80),(2.45,5.35,1.27),(.21,5.39,-.92)]:
        for j in range(21):
            x=cx+r.uniform(-.48,.48);y=cy+r.uniform(-.15,.54);z=cz+r.uniform(-.44,.44)
            k.gem(x,y,z,r.uniform(.15,.28),r.uniform(.065,.146),r.uniform(.125,.212),
                  r.choice(['dfb638','e8c447','aec247','d2bf42','a2aa3b','bbc02f']),6)
    return k

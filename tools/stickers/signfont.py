import sys;sys.path.insert(0,sys.argv[1]+'/fl')
import numpy as np,re
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from skimage.measure import find_contours,approximate_polygon
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from signs import SIGNS,NAMES,L
S={k:v for k,v in SIGNS.items() if k in '৳₹₦₨'}
S['₱']=(64,[L(14,94,14,8),'14 8 60 2 60 56 14 54',L(2,22,64,22),L(2,39,64,39)])
S['₩']=(76,[L(6,8,22,92),L(22,92,38,14),L(38,14,54,92),L(54,92,70,8),L(1,42,75,42),L(1,60,75,60)])
S['₽']=(60,[L(16,94,16,8),'16 8 60 2 60 56 16 54',L(3,54,16,54),L(3,73,42,73)])
S['₺']=(60,['20 8 20 40 20 70 20 92','20 92 42 94 56 80 56 56',L(4,48,42,32),L(4,66,42,50)])
def bez(p):
    P=np.array([float(x) for x in re.findall(r'-?\d*\.?\d+',p)]).reshape(-1,2);o=[];c=P[0];u=np.linspace(0,1,200)[:,None]
    for i in range(1,len(P),3):
        a,b,d=P[i:i+3];o.append((1-u)**3*c+3*(1-u)**2*u*a+3*(1-u)*u*u*b+u**3*d);c=d
    return np.concatenate(o)
def build(w,weight,out):
    CAP=700;g={'.notdef':TTGlyphPen(None).glyph()};m={'.notdef':(500,0)};cm={}
    for ch,(W,st) in S.items():
        k=(CAP-w)/86;pad=200;H=1200;wd=int(W*k+w+2*pad);im=Image.new('L',(wd,H),0);D=ImageDraw.Draw(im)
        for s in st:
            for x,y in bez(s): X=pad+w/2+x*k;Y=250+w/2+(y-7)*k;D.ellipse([X-w/2,Y-w/2,X+w/2,Y+w/2],fill=255)
        a=nd.gaussian_filter(np.array(im)/255.,2);ys,xs=np.where(a>.5);x0=xs.min();base=250+CAP;pen=TTGlyphPen(None)
        for c in find_contours(a,.5):
            c=approximate_polygon(c,.7)[:-1]
            if len(c)<3: continue
            pts=[(round(x-x0+45),round(base-y)) for y,x in c];pen.moveTo(pts[0]);[pen.lineTo(p) for p in pts[1:]];pen.closePath()
        n='uni%04X'%ord(ch);g[n]=pen.glyph();m[n]=(int(xs.max()-x0+90),45);cm[ord(ch)]=n
    f=FontBuilder(1000,isTTF=True);f.setupGlyphOrder(list(g));f.setupCharacterMap(cm);f.setupGlyf(g);f.setupHorizontalMetrics(m)
    f.setupHorizontalHeader(ascent=970,descent=-240);f.setupNameTable({'familyName':'appledhd signs','styleName':'Bold' if weight>500 else 'Regular'});f.setupOS2(usWeightClass=weight,sTypoAscender=970,sTypoDescender=-240,usWinAscent=970,usWinDescent=240);f.setupPost()
    f.font.flavor='woff2';f.save(out)
build(82,400,'src/app/fonts/signs-400.woff2');build(122,700,'src/app/fonts/signs-700.woff2')

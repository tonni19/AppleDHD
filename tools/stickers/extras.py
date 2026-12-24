import sys;sys.path.insert(0,sys.argv[1]+'/fl')
from paint import *
from signs import *
O=sys.argv[1]+'/fl/';w=sys.argv[2]
def T(p,k,dx,dy,r=0):
    q=np.array([float(x) for x in re.findall(r'-?\d*\.?\d+',p)]).reshape(-1,2)*k;t=np.radians(r)
    return ' '.join(f'{v:.2f}' for v in (q@np.array([[np.cos(t),np.sin(t)],[-np.sin(t),np.cos(t)]])+[dx,dy]).ravel())
def moon():
    a=Art(7);o='236 38 118 28 34 110 36 212 38 312 122 356 206 350 280 344 334 304 348 256';i='348 256 290 284 220 266 194 212 168 158 184 86 236 38'
    b=a.fill(a.poly(o,i),RED);g=Image.new('L',(N,N),255);ImageDraw.Draw(g).line([tuple(p*K) for p in bez(o)],fill=0)
    d=nd.distance_transform_edt(np.array(g)>0)/K;a.fill(b&(d>22+a.big*3),YEL)
    a.stroke(o,10.5,(.5,.6));a.stroke(i,10.5,(.6,.5))
    a.shut(104,206,34,16,9.5);a.shut(158,226,32,15,9.5);a.smile(122,250,18,7,5.5)
    s=['290 78 294 100 300 108 324 114','324 114 304 122 298 130 292 156','292 156 286 132 280 124 256 118','256 118 280 110 286 102 290 78']
    a.fill(a.poly(*s),'#ffd21f')
    for p in s:a.stroke(p,8.5,(.7,.7))
    a.cut(O+'moon.png')
AP=['0 -52 -26 -78 -84 -66 -86 -4 -88 50 -52 84 -20 80 -8 78 8 78 20 80','20 80 54 84 88 46 86 -6 84 -66 28 -78 0 -52']
def apple(a,x,y,k,r,skin,shade,flesh=None):
    P=[T(p,k,x,y,r) for p in AP];st=T('0 -50 0 -66 4 -82 14 -96',k,x,y,r)
    b=a.poly(*P);a.stroke(st,24*k+4,(.8,1));
    b=a.fill(b,skin)
    if shade:
        c=a.poly(*[T(p,k,x-20*k,y-12*k,r) for p in AP]);a.put(b&~a.rough(c,.1),shade)
    if flesh:a.rind(b,17,flesh)
    a.stroke(P[0],10.5,(.7,1));a.stroke(P[1],10.5,(1,.6));a.stroke(st,14*k,(.9,1),'#7a4526')
    l=[T('12 -74 18 -104 46 -116 74 -110',k,x,y,r),T('74 -110 66 -80 40 -66 12 -74',k,x,y,r)];a.fill(a.poly(*l),'#a9bb62');[a.stroke(p,8,(.7,.7)) for p in l]
def apples():
    a=Art(11);apple(a,110,168,.92,-10,'#bccb74','#97a855');apple(a,284,166,.92,10,'#ffd34a','#e9ac33');apple(a,196,262,1.12,-3,RED,None,FLESH)
    a.seed(172,262,8,34,16);a.seed(220,264,-4,34,16);a.smile(196,288,20,8,6);a.cut(O+'apples.png')
def bell():
    a=Art(9);P=['186 62 250 52 286 100 290 162 293 222 306 244 336 272','336 272 352 296 336 306 312 308 232 314 146 316 72 312','72 312 46 310 38 296 54 276 82 248 90 226 92 166 95 106 128 68 186 62']
    a.stroke('188 62 180 34 206 24 210 44',13,(1,1));cl=['152 312 156 362 230 360 234 308','234 308 206 312 180 313 152 312'];a.fill(a.poly(*cl),'#b35f41');a.stroke(cl[0],10,(.8,.8))
    b=a.fill(a.poly(*P),'#ffd34a');c=a.poly('60 20 200 20 240 90 246 170 250 230 262 270 300 330','300 330 200 330 100 330 0 330','0 330 0 200 0 100 60 20');a.put(b&~a.rough(c,.1),'#eeb03a')
    for p,e in zip(P,[(.7,.8),(.8,.8),(.8,.6)]):a.stroke(p,10.5,e)
    a.stroke('84 270 140 280 240 278 300 268',7.5,(.4,.5))
    a.seed(166,182,7,34,16);a.seed(216,184,-4,34,16);a.smile(190,208,20,8,6)
    a.stroke('52 126 44 142 40 158 40 174',8.5,(.5,.7));a.stroke('330 122 340 138 344 154 344 170',8.5,(.5,.7));a.cut(O+'bell.png')
def coin(c):
    a=Art(20+ord(c)%17);P=['196 38 110 34 40 104 42 194 44 286 116 346 198 344','198 344 284 342 346 278 342 188 338 100 276 40 196 38'];b=a.fill(a.poly(*P),'#d3c878');a.rind(b,27,YEL,2.5)
    a.stroke(P[0],12,(.7,1));a.stroke(P[1],12,(1,.6));W,S=SIGNS[c];k=1.72 if W<80 else 1.5
    for s in S:a.stroke(T(s,k,192-W*k/2,191-50*k),21,(.75,.8))
    a.cut(O+NAMES[c]+'.png')
{'moon':moon,'apples':apples,'bell':bell}.get(w,lambda:[coin(c) for c in w])()

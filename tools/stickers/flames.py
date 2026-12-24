import sys;sys.path.insert(0,sys.argv[1]+'/fl')
from paint import *
O=sys.argv[1]+'/fl/'
E6=[(.7,.5),(.6,.7),(.75,.55),(.6,1),(1,.55),(.6,.7)]
def body(a,P,rim,flesh,w=23,core=None,cw=42):
    b=a.fill(a.poly(*P),rim);a.rind(b,w,flesh)
    if core: a.rind(b,cw,core)
    for p,e in zip(P,E6): a.stroke(p,10.5,e)
LIT=['122 200 102 150 126 112 158 86 184 64 188 44 170 24','170 24 232 32 268 84 256 154','256 154 276 148 290 132 288 106',
 '288 106 322 138 340 186 335 236 328 308 272 352 194 352','194 352 112 352 54 308 52 242 51 206 62 180 82 154','82 154 84 180 98 196 122 200']
LOW=['118 236 100 178 132 150 160 128 190 104 212 92 236 104','236 104 218 122 234 146 248 160 256 176 254 196 246 214','246 214 268 208 280 192 280 168',
 '280 168 312 192 330 222 326 260 320 320 268 350 194 350','194 350 114 350 60 318 60 264 60 236 66 214 82 194','82 194 86 216 98 232 118 236']
def lit(name,rim,flesh,core=None,cw=42):
    a=Art(3);body(a,LIT,rim,flesh,23,core,cw)
    a.seed(167,248,9,40,19);a.seed(221,253,-2,38,18);a.smile(192,280,22,9,6)
    a.ray(106,76,-32,50,20);a.ray(268,46,28,52,21);a.ray(334,88,48,44,19)
    a.cut(O+name+'.png')
def low(name,rim,flesh):
    a=Art(5);body(a,LOW,rim,flesh,22)
    a.shut(160,268,36,17,10);a.shut(222,272,36,17,10);a.smile(190,298,18,7,5.5)
    a.cut(O+name+'.png')
{'flameC':lambda:lit('flameC',RED,'#ffb84d',YEL),'flameD':lambda:lit('flameD',RED,YEL),'flame':lambda:lit('flame',RED,FLESH),'flameB':lambda:lit('flameB',RED,'#ffb84d',FLESH),'flame-low':lambda:low('flame-low','#ee9a6c','#ffecc0'),'flame-out':lambda:low('flame-out','#b9afae','#f3ede6')}[sys.argv[2]]()

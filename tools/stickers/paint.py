"""Paints stickers with an uneven, grainy ink brush. Units are the 384px sheet of the set."""
import sys,re,numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
K=4;N=384*K
RED='#da4a3b';FLESH='#ffe29e';YEL='#fff07e';SEED='#5a3c20';INK='#000000'
def rgb(h): return np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
def bez(p):
    t=[float(x) for x in re.findall(r'-?\d*\.?\d+',p)];P=np.array(t).reshape(-1,2);out=[];c=P[0]
    for i in range(1,len(P),3):
        a,b,d=P[i:i+3];u=np.linspace(0,1,90)[:,None];out.append((1-u)**3*c+3*(1-u)**2*u*a+3*(1-u)*u*u*b+u**3*d);c=d
    return np.concatenate(out)
class Art:
    def __init__(s,seed=3):
        s.r=np.random.default_rng(seed);s.im=np.zeros((N,N,3),'float32');s.a=np.zeros((N,N),bool)
        s.g=s.noise(3.2);s.m=s.noise(16);s.big=s.noise(90)
    def noise(s,k):
        n=nd.gaussian_filter(s.r.standard_normal((N,N),dtype='float32'),k);return n/n.std()
    def rough(s,m,amp=.13,soft=3.5): b=nd.gaussian_filter(m.astype('float32'),soft);return (b+(s.g*.7+s.m*.5)*amp>.5)&(b>.04)
    def poly(s,*paths):
        i=Image.new('1',(N,N));ImageDraw.Draw(i).polygon([tuple(p*K) for q in paths for p in bez(q)],fill=1);return np.array(i)
    def put(s,m,c): s.im[m]=rgb(c);s.a|=m
    def fill(s,m,c): m=s.rough(m,.1);s.put(m,c);return m
    def stroke(s,p,w=10,ends=(.6,.6),c=INK,amp=.13):
        q=bez(p);d=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];L=d[-1];n=max(int(L*2),8);x=np.linspace(0,L,n)
        X=np.interp(x,d,q[:,0]);Y=np.interp(x,d,q[:,1]);u=x/L
        wob=nd.gaussian_filter1d(s.r.standard_normal(n),min(50,n/5),mode='nearest');wob=wob/(wob.std()+1e-6)*.07
        e=min(.3,34/L);pr=np.minimum(ends[0]+(1-ends[0])*np.clip(u/e,0,1)**.7,ends[1]+(1-ends[1])*np.clip((1-u)/e,0,1)**.7)
        W=w*(pr+wob*(pr>.8));i=Image.new('1',(N,N));D=ImageDraw.Draw(i)
        for a,b,z in zip(X,Y,W): D.ellipse([(a-z/2)*K,(b-z/2)*K,(a+z/2)*K,(b+z/2)*K],fill=1)
        m=s.rough(np.array(i),amp,3);s.put(m,c);return m
    def rind(s,body,w,c,wob=3.2):
        d=nd.distance_transform_edt(body)/K;m=d>w+s.big*wob
        m=nd.gaussian_filter(m.astype(float),7*K/4)>.5;return s.fill(m,c)
    def seed(s,x,y,tilt=0,h=36,w=17):
        t=np.radians(tilt)
        def R(p):
            q=np.array([float(v) for v in re.findall(r'-?\d*\.?\d+',p)]).reshape(-1,2)*[w/2,h/2];q=q@np.array([[np.cos(t),np.sin(t)],[-np.sin(t),np.cos(t)]])+[x,y];return ' '.join(f'{v:.2f}' for v in q.ravel())
        o='.1 -1.15 .5 -.6 1 -.1 1 .35 1 .8 .6 1 0 1 -.6 1 -1 .75 -1 .35 -1 -.15 -.45 -.5 .1 -1.15'
        s.fill(s.poly(R(o)),INK);i='.05 -.45 .25 -.1 .45 .05 .42 .35 .4 .6 .2 .68 0 .68 -.25 .68 -.42 .55 -.42 .3 -.4 0 -.1 -.2 .05 -.45'
        s.fill(s.poly(R(i)),SEED)
    def smile(s,x,y,w=22,d=9,t=6): s.stroke(f'{x-w/2} {y} {x-w/4} {y+d} {x+w/4} {y+d} {x+w/2} {y-1}',t,(.5,.5))
    def shut(s,x,y,w=34,d=15,t=9.5): s.stroke(f'{x-w/2} {y} {x-w/4} {y+d} {x+w/4} {y+d} {x+w/2} {y}',t,(.6,.6))
    def ray(s,x,y,a,L=38,w=15,c=RED):
        t=np.radians(a);M=np.array([[np.cos(t),np.sin(t)],[-np.sin(t),np.cos(t)]])
        P=np.array([0,-1,.7,-.9,1.05,-.4,.8,.1,.6,.55,.25,.8,0,1,-.3,.7,-.9,.2,-1,-.3,-1.05,-.8,-.5,-1,0,-1]).reshape(-1,2)
        f=lambda k:' '.join(f'{v:.2f}' for v in ((P*[w/2*k,L/2*(1-(1-k)*.45)])@M+[x,y]).ravel())
        s.fill(s.poly(f(1.0)),INK);s.fill(s.poly(f(.5)),c)
    def cut(s,path,border=15):
        G=200;A=np.pad(s.a,G);d=nd.distance_transform_edt(~A)/K;m=nd.distance_transform_edt(d<border+30)/K>30
        m=nd.gaussian_filter(m.astype(float),12)>.5;m|=d<10;m=m[G:-G,G:-G]
        out=np.zeros((N,N,4),'float32');out[...,:3]=255;out[s.a,:3]=s.im[s.a];out[...,3]=m*255
        i=Image.fromarray(out.astype('uint8'),'RGBA');i=i.convert('RGBa').resize((384,384),Image.LANCZOS).convert('RGBA')
        b=i.getchannel('A').getbbox();print(path,b);i.save(path,optimize=True)

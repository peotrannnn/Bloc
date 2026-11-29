#!/usr/bin/env python3
"""Vẽ favicon con Blocker NHÌN TRỰC DIỆN bằng numpy + Pillow, KHÔNG cần three.js / trình duyệt / mạng.
   Dùng đúng hình học trong js/view/pawns.js (bodyGeo: Lathe, z nén .6) và js/view/blocker.js (mặt, biểu tượng tròn, 2 tai, 2 chân + ủng).
   python3 tools/render-blocker-icon.py   → img/favicon.png (256), favicon-64.png, favicon-32.png, img/favicon.ico, favicon.ico (gốc repo)
   (Bản chụp bằng three.js thật: tools/make-favicon.py. Hai cách cho hình gần giống nhau; cách này không phụ thuộc môi trường.)"""
import os, shutil
import numpy as np
from PIL import Image
root=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
R,H=.4,.5; SZ=.6                         # CFG.PAWN.R, H; z nén .6
YEL=np.array([255,215,0],float); BLK=np.array([17,17,17],float)   # CFG.BLOCKER.color #FFD700, ủng #111111
PX=2100                                  # px mỗi đơn vị model (siêu mẫu, cuối cùng thu nhỏ)
x0,x1,y0,y1=-.52,.52,-.37,1.02
Wd,Hd=int((x1-x0)*PX),int((y1-y0)*PX)
X=(x0+(np.arange(Wd)+.5)/PX)[None,:]*np.ones((Hd,1))
Y=(y1-(np.arange(Hd)+.5)/PX)[:,None]*np.ones((1,Wd))
col=np.zeros((Hd,Wd,3));zb=np.full((Hd,Wd),-9.);al=np.zeros((Hd,Wd),bool)
Ldir=np.array([.35,.55,.76]);Ldir/=np.linalg.norm(Ldir)
def shade(n):
    n=n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
    d=np.maximum((n*Ldir).sum(-1),0)
    return np.clip(.50+.62*d+.10*n[...,1],0,1.08)[...,None]
def put(mask,z,rgb):
    global zb,al
    m=mask&(z>zb); col[m]=rgb[m]; zb=np.where(m,z,zb); al|=m

# ---- thân: Lathe (đúng bodyGeo) ----
pts=[(0,0),(R*.7,0)]
for i in range(13):
    a=i/12*np.pi/2; pts.append((R*.7+np.sin(a)*R*.3,(1-np.cos(a))*.08))
pts.append((R,H))
for i in range(17):
    a=i/16*np.pi/2; pts.append((np.cos(a)*R,H+np.sin(a)*R))
rs=np.array([p[0] for p in pts]);ys=np.array([p[1] for p in pts]);idx=np.arange(len(pts))
r=np.interp(Y,ys,rs); dy=1e-4; rp=(np.interp(Y+dy,ys,rs)-np.interp(Y-dy,ys,rs))/(2*dy)
inb=(Y>=0)&(Y<=ys.max())&(np.abs(X)<r)
z=SZ*np.sqrt(np.maximum(r*r-X*X,0))
n=np.stack([X,-r*rp,z/SZ**2],-1)
# mặt (texture 512 của Pawns.faceTex): u=0 là chính diện, v theo chỉ số điểm biên dạng
phi=np.arctan2(X,z/SZ); u=(phi/(2*np.pi))%1; v=np.interp(Y,ys,idx)/(len(pts)-1)
tx,ty=u*512,(1-v)*512
dark=np.zeros_like(inb)
for ox in (.91*512,-.09*512):
    lx=(tx-ox)/(.18*512/256); ly=(ty-.23*512)/(.34*512/256)
    for ex in (90,166): dark|=np.hypot(lx-ex,ly-120)<12
    d=np.hypot(lx-128,ly-155); ang=np.arctan2(ly-155,lx-128)
    dark|=(np.abs(d-24)<=3)&(ang>=np.pi/4)&(ang<=3*np.pi/4)
    for a in (np.pi/4,3*np.pi/4): dark|=np.hypot(lx-(128+24*np.cos(a)),ly-(155+24*np.sin(a)))<3
base=np.where(dark[...,None],0.,YEL)
put(inb,z,base*shade(n))

# ---- biểu tượng tròn (CircleGeometry r=.15 tại y=.25, mặt phẳng z=R*.6+.01) ----
cx,cy,rr=0.,.25,.15
dx=(X-cx)/rr*128; dy_=-(Y-cy)/rr*128       # toạ độ canvas 256 (y xuống)
rho=np.hypot(dx,dy_); ang=np.arctan2(dy_,dx)
disc=rho<=128
quad=((ang>=0)&(ang<=np.pi/2))|((ang<=-np.pi/2))      # BR và TL (canvas)
black=(rho>=115)&(rho<=125)|((rho<=120)&quad)
sym=np.where(black[...,None],0.,YEL)
put(disc&(rho<=125),np.full(X.shape,R*SZ+.01),sym*shade(np.array([0,0,1.])[None,None,:]*np.ones((Hd,Wd,1))))

# ---- chân (xi-lanh r=.025 tại x=±.18; trên vàng, dưới ủng đen) ----
for sx in (-.18,.18):
    t=(X-sx)/.025; ok=np.abs(t)<1; nz=np.sqrt(np.maximum(1-t*t,0))*.025
    nn=np.stack([t,np.zeros_like(t),np.sqrt(np.maximum(1-t*t,0))],-1)
    put(ok&(Y<0)&(Y>=-.175),nz,YEL*shade(nn))
    put(ok&(Y<-.175)&(Y>=-.35),nz,BLK*shade(nn))

# ---- hai tai (nón 3 cạnh, bán kính .08, cao .12, xoay x π/3, đặt (±.16, .9, .1)) ----
def tri(a,b,c,rgb):
    nrm=np.cross(b-a,c-a); cen=(a+b+c)/3-ctr
    if nrm@cen<0: nrm=-nrm
    pr=lambda p:(p[0],p[1])
    (ax,ay),(bx,by),(cx_,cy_)=pr(a),pr(b),pr(c)
    den=(by-cy_)*(ax-cx_)+(cx_-bx)*(ay-cy_)
    if abs(den)<1e-12: return
    l1=((by-cy_)*(X-cx_)+(cx_-bx)*(Y-cy_))/den
    l2=((cy_-ay)*(X-cx_)+(ax-cx_)*(Y-cy_))/den
    l3=1-l1-l2; ins=(l1>=0)&(l2>=0)&(l3>=0)
    zz=l1*a[2]+l2*b[2]+l3*c[2]
    put(ins,zz,rgb*shade(np.broadcast_to(nrm,(Hd,Wd,3))))
c,s=np.cos(np.pi/3),np.sin(np.pi/3)
for sx in (-.16,.16):
    loc=[np.array([0,.06,0.])]+[np.array([.08*np.sin(t),-.06,.08*np.cos(t)]) for t in np.radians([0,120,240])]
    P=[np.array([p[0]+sx,p[1]*c-p[2]*s+.9,p[1]*s+p[2]*c+.1]) for p in loc]
    ctr=sum(P)/4
    for i in (1,2,3): tri(P[0],P[i],P[i%3+1],YEL)
    tri(P[1],P[2],P[3],YEL)

# ---- hoàn thiện: nền trong suốt, thu nhỏ siêu mẫu, cắt sát, chừa lề ----
img=Image.fromarray(np.dstack([np.clip(col,0,255).astype('uint8'),(al*255).astype('uint8')]),'RGBA')
bb=img.getchannel('A').getbbox(); img=img.crop(bb)
side=int(max(img.size)*1.14); sq=Image.new('RGBA',(side,side),(0,0,0,0)); sq.paste(img,((side-img.width)//2,(side-img.height)//2),img)
out=os.path.join(root,'img')
for sz,name in ((256,'favicon.png'),(64,'favicon-64.png'),(32,'favicon-32.png')):
    sq.resize((sz,sz),Image.LANCZOS).save(os.path.join(out,name),optimize=True)
sq.resize((256,256),Image.LANCZOS).save(os.path.join(out,'favicon.ico'),sizes=[(16,16),(32,32),(48,48)])
shutil.copy(os.path.join(out,'favicon.ico'),os.path.join(root,'favicon.ico'))
print('Đã lưu img/favicon*.png + favicon.ico')

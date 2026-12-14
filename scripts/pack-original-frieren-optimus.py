"""Faithful V7.21 pixel cluster pass for Frieren and Optimus.
Four original runtime sheets are inputs. Keep authored silhouettes, final sockets
and native animation logic. Finite 2x grid pixels (no blur/upscaled vector art).
Run: python scripts/pack-original-frieren-optimus.py PROJECT_ROOT [OUTPUT_ROOT]
"""
from pathlib import Path
import sys, json, math, hashlib
from PIL import Image
import numpy as np

root=Path(sys.argv[1]); out=Path(sys.argv[2]) if len(sys.argv)>2 else root
source=root/'game/assets/fighter-motion-generated'
target=out/'game/assets/fighter-illustration';target.mkdir(parents=True,exist_ok=True)
FORMS=['frieren','frieren_ssj','optimus','optimus_ssj']
R=2; W=192*R; H=128*R; MW=2048; PAD=4
Y,X=np.indices((H,W)); lx=X/R; ly=Y/R
LIVE_SHA={
 'frieren':'f1c2213ffaacf6a662a4ec23759af202176a0b8485262b058cb049561f7d1c31',
 'frieren_ssj':'e7d48e4a18cf85ee9d8acd8772dee8ae18e2af2082ab8a0b48fbed64731d02a9',
 'optimus':'8a9cce36a56089deea05146103167b60694d615c4a59ebc4c185370662fca595',
 'optimus_ssj':'de6da870833946016d52732f1b780c9bf380506e4df75e664bb6655af16bfa4c',
}
CLASSIC=('idle-0','idle-1','idle-2','idle-3','stride-0','stride-12','stride-24','stride-36','punch-3','kick-3','defend-2','ki-2')

def remap(img, dx=0, dy=0):
    xx=np.clip(np.rint(X-np.broadcast_to(dx, (H,W))*R).astype(int),0,W-1)
    yy=np.clip(np.rint(Y-np.broadcast_to(dy, (H,W))*R).astype(int),0,H-1)
    return img[yy,xx]

def isolate(img,mask,dx,dy):
    lay=np.where(mask[:,:,None],img,0)
    stage=img.copy();stage[mask]=0
    new=remap(lay,dx,dy);dst=new[:,:,3]>0
    # Do not overwrite the face, hand, or other foreground pixels.
    stage[dst & ((stage[:,:,3]<96)|mask)]=new[dst & ((stage[:,:,3]<96)|mask)]
    return stage

def edge_pixels(img, protect):
    # Inner half-pixel stair repairs: at an isolated crisp diagonal, taper
    # just the corner using the neighboring native pixel instead of blur.
    out=img.copy(); c=img[:,:,:3].astype(float); a=img[:,:,3]
    c0=np.roll(c,-1,0);c1=np.roll(c,1,1)
    a0=np.roll(a,-1,0);a1=np.roll(a,1,1)
    near=(np.abs(c0-c1).sum(2)<30)&(np.abs(c-c0).sum(2)>40)
    mask=(X%2==0)&(Y%2==1)&near&(a0>220)&(a1>220)&(a>220)&(~protect)
    out[:,:,:3][mask]=np.floor(c[mask]*.65+c0[mask]*.35+.5).astype(np.uint8)
    return out

def wheeldetail(img,s,n):
    # Native three tire hubs are stable relative to the left edge of the
    # tractor. Rotate a small brushed-steel lug polisher within the originals;
    # tires, wheelbase and ground contact don't move.
    a=img[:,:,3]; c=img[:,:,:3].astype(float)
    for x0 in [s['x']+9,s['x']+21.8,s['x']+52]:
        y0=118.7
        rad=np.sqrt((lx-x0)**2+(ly-y0)**2)
        phi=np.arctan2(ly-y0,lx-x0)
        w=(rad>1.15)&(rad<3.25)&(a>190)&(np.max(c,2)-np.min(c,2)<35)&(c.mean(2)>34)
        # Thread an asymmetrical rotating lug glint through the original
        # hub dots rather than overlaying a new wheel illustration.
        lit=(np.cos(phi+2*math.pi*n/24)>0.62)
        c[w & lit]+=12
        c[w & ~lit]-=4
    q=img.copy();q[:,:,:3]=np.clip(c,0,255).astype(np.uint8);return q

def cel_at(src,entry):
    b=entry['frame'];s=entry['spriteSourceSize']; frame=Image.new('RGBA',(W,H))
    tile=src.crop((b['x'],b['y'],b['x']+b['w'],b['y']+b['h'])).resize((R*b['w'],R*b['h']),Image.Resampling.NEAREST)
    frame.paste(tile,(R*s['x'],R*s['y']))
    return np.array(frame)

def transform(form,d,k,img):
    s=d['frames'][k]['spriteSourceSize']; prefix,seq=k.rsplit('-',1);seq=int(seq)
    walking=prefix in ('stride','walk'); dash=prefix=='dash'
    n=seq if prefix=='stride' else seq*48/(18 if prefix=='walk' else 4)
    phase=2*math.pi*n/48
    is_frieren=form.startswith('frieren'); truck=form=='optimus_ssj'
    # Exclude native cast/strike sockets and feet from decorative pixels.
    motion=d['motions']; socket=motion['frames'].get(k, motion['punch'] if prefix=='punch' else None)
    # Hand seals/cast head, retinal shape, and silhouette stay intact.
    shield=(ly>=115)
    if socket is not None: shield|=(lx-socket[0])**2+(ly-socket[1])**2<=10.0
    if is_frieren: shield|=(ly<87)&(lx>=s['x']+12)&(lx<=s['x']+34)
    elif not truck: shield|=(ly<78)
    out=edge_pixels(img,shield); c=out[:,:,:3].astype(float); a=out[:,:,3]
    r,g,b=c[:,:,0],c[:,:,1],c[:,:,2]
    if is_frieren:
        # Keep face and white/gold shape. Put two very small reflected lines
        # in existing staff gem and sleeve pixels (native colors, no glow).
        red_gem=(r>75)&(r>g*1.47)&(r>b*1.34)&(ly<86)&(a>215)
        teal_gem=(b>r*1.52)&(g>r*1.58)&(g>78)&(ly<91)&(a>215)
        metal=(r>119)&(g>70)&(r>g*1.14)&(g>b*1.15)&(ly>=85)&(ly<108)&(a>220)
        lit=(X%2==0)&(Y%2==0)&(~shield)
        c[(teal_gem|red_gem)&lit]+=np.array([8,8,8])
        c[metal&lit]+=np.array([5,4,2])
        out[:,:,:3]=np.clip(c,0,255).astype(np.uint8)
        # Weight a delayed ponytail flutter by distance from its fixed roots.
        if walking or dash or prefix in ('idle','defend','launch') or prefix.startswith('combo'):
            h=(lx<s['x']+15)&(ly>=86)&(ly<=103)&(a>70)
            col=(b>=r*.96)&(g>=r*.82)&(r>42)
            sleep=(math.sin(phase-.72) if walking else [-.1,.45,1,.62][min(seq,3)] if dash else [-.12,.13,.28,.52,.65,.45,.31,.21,.12][min(seq,8)])
            follow=np.clip((ly-86)/13,0,1)
            out=isolate(out,h&col, -1.55*sleep*follow, .65*abs(sleep)*follow)
        # Hinge the original staff tip around the unmodified grip. A 0.5px
        # follow-through in the walking/guard recovery is enough at game scale.
        if walking or prefix=='defend':
            shaft_mask=(lx>=s['x']+s['w']*.77)&(ly<91)&(ly>=s['y'])&(out[:,:,3]>75)
            lag=(math.sin(phase-1.07) if walking else [0,.68,-.55,.32][min(seq,3)])
            tip=np.clip((89-ly)/23,0,1)
            out=isolate(out,shaft_mask,.72*lag*tip,.38*abs(lag)*tip)
        # Tiny heel roll only on the unplanted boot at swing apex.
        if prefix=='stride':
            cx,cy=d['contactGait']['contacts'][seq]
            side=lx<cx-6.5 if cx>98 else lx>cx+6.5
            sel=side&(ly>=117)&(ly<=126)&(out[:,:,3]>95)&((out[:,:,0]>out[:,:,2]*1.15))
            strength=max(0,math.sin(math.pi*(seq%24)/24))
            if strength>.55:out=isolate(out,sel,.35*math.sin(phase),-.7*strength)
    elif truck:
        if walking or dash:
            # Steel and red pixels compress upward only above the stationary
            # chassis. A half-pixel spring at the top ramps to zero by y=100.
            weight=np.clip((100-ly)/22,0,1)
            spring=(math.sin(phase-.42)*.72 if walking else [.1,-.6,-.85,.4][min(seq,3)])
            out=remap(out,0,spring*weight)
            out=wheeldetail(out,s,n)
    else:
        # Camber under the heavy robot's shoulder follows the loaded leg. The
        # feet and ankles stay native, red panels, helmet, and arm shape retained.
        if walking or dash:
            weight=np.minimum(np.clip((ly-78)/8,0,1),np.clip((105-ly)/9,0,1))
            load=(math.sin(phase-.9)*.92 if walking else [.1,.6,1,.5][min(seq,3)])
            q=remap(out,0,load*weight)
            band=(ly>79)&(ly<102)
            out[band]=q[band]
        c=out[:,:,:3].astype(float);rr,gg,bb=c[:,:,0],c[:,:,1],c[:,:,2]
        steel=(np.max(c,2)-np.min(c,2)<32)&(rr>107)&(ly>81)&(ly<111)
        chassis=(rr>92)&(rr>gg*2.1)&(rr>bb*1.67)&(ly>74)&(ly<97)
        glint=(X%2==1)&(Y%2==0)&(out[:,:,3]>224)&(~shield)
        c[steel&glint]+=6; c[chassis&glint]+=np.array([6,2,2])
        out[:,:,:3]=np.clip(c,0,255).astype(np.uint8)
    # All edits above are cosmetic. Keep exact original logical contact and
    # socket neighborhoods, even for diagonal/low-opacity original pixels.
    if socket is not None:
        lock=(lx-socket[0])**2+(ly-socket[1])**2<=10.0
        out[lock]=img[lock]
    if prefix=='stride' and not truck:
        cx,cy=d['contactGait']['contacts'][seq]
        lock=(lx-cx)**2+(ly-cy)**2<=6.25
        out[lock]=img[lock]
    return out

def page(form):
    f=source/(form+'.png'); digest=hashlib.sha256(f.read_bytes()).hexdigest()
    if digest!=LIVE_SHA[form]: raise ValueError('Unexpected original source '+form+' '+digest)
    art=Image.open(f).convert('RGBA');d=json.loads((source/(form+'.json')).read_text())
    reps={}; detail={}; items=[]
    for name,e in d['frames'].items():
        img=cel_at(art,e); q=transform(form,d,name,img)
        yy,xx=np.where(q[:,:,3]>0); l,r,t,b=int(xx.min()),int(xx.max()+1),int(yy.min()),int(yy.max()+1)
        h=b-t;w=r-l;items.append((name,l,t,w,h,Image.fromarray(q[t:b,l:r])))
        detail[name]={'changedSubpixels':int(np.sum(np.any(q!=img,axis=2))), 'oldFoot':d['contactGait']['contacts'][int(name.rsplit('-',1)[1])] if name.startswith('stride-') else None}
        reps[name]=name
    for i,k in enumerate(CLASSIC):reps['classic-'+str(i)]=k
    pieces=[]; png=Image.new('RGBA',(MW,MW));frames={};pageByFrame={};x=y=PAD;row=right=bot=0
    def flush():
        nonlocal x,y,row,right,bot,frames,png
        pieces.append((frames,png.crop((0,0,right,bot))))
        png=Image.new('RGBA',(MW,MW));frames={};x=y=PAD;row=right=bot=0
    for name,l,t,w,h,img in sorted(items,key=lambda c:(-c[4],-c[3])):
        if x+w+PAD>MW:x=PAD;y+=row+PAD;row=0
        if y+h+PAD>MW:flush()
        png.paste(img,(x,y));frames[name]={'frame':dict(x=x,y=y,w=w,h=h),'rotated':False,'trimmed':True,
          'spriteSourceSize':dict(x=l,y=t,w=w,h=h),'sourceSize':dict(w=W,h=H)}
        right=max(right,x+w+PAD);bot=max(bot,y+h+PAD)
        if pieces:pageByFrame[name]=len(pieces)
        x+=w+PAD;row=max(row,h)
    if frames:flush()
    for i,(frames,img) in enumerate(pieces):
        k=form+'-hd'+('-page'+str(i) if i else ''); image=k+'.webp'
        img.save(target/image,lossless=True,quality=90,method=4)
        data=dict(frames=frames,meta={'image':image,'size':dict(w=img.width,h=img.height),'scale':'1'})
        if not i:data.update(variants=reps,renderRatio=R,pageByFrame=pageByFrame,nativeSourceSha256=digest,detail=detail)
        (target/(k+'.json')).write_text(json.dumps(data,separators=(',',':'))+'\n')
        print(form,i,len(frames),img.size)
for form in FORMS:page(form)

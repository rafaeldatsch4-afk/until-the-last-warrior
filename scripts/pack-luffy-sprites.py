"""Pack the original ImageGen source sprites as Phaser atlases (Pillow).
This tool crops, aligns and samples existing raster art. It never draws characters.
Usage: python scripts/pack-luffy-sprites.py DIR_WITH_BASE_GEAR2_GEAR5_AND_STEAM
"""
from pathlib import Path
from statistics import median
from math import pi, sin
import json
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / 'game' / 'assets'
SRC = Path(sys.argv[1])
W, H = 192, 128
N = Image.Resampling.NEAREST

def segment(src, cols, rows):
    # Detect the transparent gutters closest to the grid divisions. Some
    # image exports place their grid in a slightly asymmetric outer margin.
    a = src.getchannel('A').point(lambda p: 255 if p >= 100 else 0)
    def cuts(num, along_x):
        extent, cross = (src.width,src.height) if along_x else (src.height,src.width)
        out = [0]
        for k in range(1,num):
            wish = round(extent*k/num)
            span=round(extent/num*.16)
            def score(i):
                r=(i-1,0,i+2,cross) if along_x else (0,i-1,cross,i+2)
                n=sum(a.crop(r).histogram()[100:])
                return n*2+abs(i-wish)
            out.append(min(range(wish-span,wish+span+1),key=score))
        return out+[extent]
    xs,ys=cuts(cols,True),cuts(rows,False)
    return [src.crop((xs[x],ys[y],xs[x+1],ys[y+1])) for y in range(rows) for x in range(cols)]

def alpha_content(im, threshold=128):
    a=im.getchannel('A')
    solid=a.point(lambda p: 255 if p >= threshold else 0)
    return solid.getbbox()

def crop_sprite(im):
    bounds=alpha_content(im,110)
    if bounds is None: raise ValueError('Empty cel in source')
    return im.crop(bounds)

def pose_geometry(im, center=None):
    mask=im.getchannel('A')
    def at(x,y): return mask.getpixel((x,y)) >= 128
    # The hip stays centered even if the drawing extends an arm or kick.
    torso=[]
    for y in range(int(im.height*.55),int(im.height*.74)):
        xs=[x for x in range(im.width) if at(x,y)]
        if xs: torso.append(xs[len(xs)//2])
    center=round(median(torso)) if center is None and torso else (center if center is not None else im.width//2)
    lo=max(0,im.width-12)
    edge=[y for y in range(int(im.height*.22),int(im.height*.72))
          if any(at(x,y) for x in range(lo,im.width))]
    hand=(im.width-4, round(median(edge))) if edge else (min(im.width-4,center+14),round(im.height*.5))
    return center, hand

def load_form(source, form, adjustments):
    raw=Image.open(source).convert('RGBA')
    if raw.getchannel('A').getextrema()[0] >= 245:
        raise ValueError(f'{source}: transparent sprites required')
    cels = [crop_sprite(i) for i in segment(raw,4,4)]
    size=median(p.height for p in cels[:4])
    if size < 50: raise ValueError(f'{source}: artwork too small: {size}')
    scale=[78,78,86][form]/size
    cels=[im.resize((round(im.width*scale),round(im.height*scale)),N) for im in cels]
    if adjustments.get('order'):
        cels=[cels[i] for i in adjustments['order']]
    ready=[]
    for i,im in enumerate(cels):
        cx,hs=pose_geometry(im)
        fix=adjustments.get(str(i),{})
        cx=fix.get('pivot',cx)
        if 'hand' in fix: hs=fix['hand']
        aerial={7:9}.get(i,0)
        y=127-im.height-aerial+fix.get('y',0)
        x=96-cx+fix.get('x',0)
        if y<0 or x<0 or x+im.width>W: raise ValueError((source,i,im.size,x,y))
        output=Image.new('RGBA',(W,H));output.paste(im,(x,y))
        ready.append((output,[x+hs[0],y+hs[1]]))
    return ready

def write_atlas(form, key, c, dir):
    grouped={}
    def seq(name, ids):
        grouped.update((name+'-'+str(i),c[n]) for i,n in enumerate(ids))
    seq('idle',[0,0,1,1,1,0])
    seq('walk',[2,2,2,2,4,4,4,3,3,3,3,3,3,4,4,4,2,2])
    seq('punch',[0,8,8,9,10,0])
    seq('kick',[0,11,11,12,13,0])
    seq('charge',[0,5,5,1,1,5])
    seq('launch',[0,8,14,15,15,15,9,10,0])
    seq('special',[0,8,14,15,10,0])
    seq('transform',[0,5,14,14,5] if form==0 else [0,5,7,7,1])
    seq('defend',[0,6,6,6])
    seq('jump',[5,7,7,7]);seq('dash',[0,2,3,0])
    seq('fall',[7,7,5]);seq('land',[5,1,0]);seq('hit',[6,10,0])
    for j,m in enumerate([[8,8,9,10,0],[11,11,12,13,0],[14,8,9,10,1]],1):
        grouped.update((f'combo-{j}-{i+1}',c[n]) for i,n in enumerate(m))
    # Artwork cuts retain the natural model. For each walk half progress
    # across three authored key poses, with small continuous origin tracking.
    for i in range(48):
        pose = ([2,4,3] if i < 24 else [3,4,2])[min(2,(i%24)//8)]
        grouped['stride-'+str(i)] = c[pose]
    contacts=[]
    step=22
    for i in range(48):
        t=(i%24)/24
        contacts.append((round(96+step*(.5-t)),126))
    walk=[[83,109,126] for _ in range(18)]
    for i in range(18):
        a=i*pi/9
        walk[i]=[round(85+3*sin(a)),round(108-3*sin(a)),126]
    sheet=Image.new('RGBA',(W*10,H*((len(grouped)+9)//10)))
    frames,sockets={},{}
    for i,(name,(cel,hand)) in enumerate(grouped.items()):
        x,y=i%10*W,i//10*H
        sheet.paste(cel,(x,y))
        frames[name]={'frame':{'x':x,'y':y,'w':W,'h':H},'rotated':False,'trimmed':False,
                      'spriteSourceSize':{'x':0,'y':0,'w':W,'h':H},'sourceSize':{'w':W,'h':H}}
        sockets[name]=hand
    target=dir/f'{key}.png'
    sheet.save(target,optimize=True)
    atlas=dict(frames=frames,meta=dict(image=target.name),
        motions=dict(punch=sockets['punch-3'],special=sockets['launch-5'],windup=sockets['launch-2'],frames=sockets),
        walk=walk, contactGait=dict(step=step,center=96,wheeled=False,maxOriginCorrection=4,contacts=contacts))
    (dir/f'{key}.json').write_text(json.dumps(atlas,separators=(',',':'))+'\n')
    selection=['idle-0','idle-1','idle-3','idle-5','walk-0','walk-4','walk-9','walk-13','punch-3','kick-3','defend-2','charge-4']
    sheet=Image.new('RGBA',(W*4,H*3))
    for i,name in enumerate(selection): sheet.paste(grouped[name][0],(i%4*W,i//4*H))
    sheet.save(ROOT/'roster'/f'{key}-v1.png',optimize=True)

def write_steam(source):
    images=[crop_sprite(im) for im in segment(Image.open(source).convert('RGBA'),4,2)]
    biggest=max(max(x.size) for x in images)
    scale=172/biggest
    plate=Image.new('RGBA',(192*4,192*2))
    for i,img in enumerate(images):
        img=img.resize(tuple(max(1,round(k*scale)) for k in img.size),N)
        # Use one common scale; the artwork actually grows then dissipates.
        plate.paste(img,(i%4*192+(192-img.width)//2,i//4*192+162-img.height))
    plate.save(ROOT/'powers'/'luffy-gear2-steam.png',optimize=True)

if __name__ == '__main__':
    # Transparent hands fill their individual cell so runtime display size
    # matches the actual strike radius, rather than the source padding.
    strikes=[crop_sprite(im) for im in segment(Image.open(SRC/'strike.png').convert('RGBA'),2,2)]
    plate=Image.new('RGBA',(384,96))
    for i,img in enumerate(strikes):
        plate.paste(img.resize((96,96),N),(i*96,0))
    plate.save(ROOT/'powers'/'luffy-rubber-strike.png',optimize=True)
    adjustment_file=SRC/'calibration.json'
    calibration=json.loads(adjustment_file.read_text()) if adjustment_file.exists() else {}
    for form,key in enumerate(['luffy','luffy_ssj','luffy_ui']):
        art=load_form(SRC/['base.png','gear2.png','gear5.png'][form],form,calibration.get(key,{}))
        write_atlas(form,key,art,ROOT/'fighter-motion')
    write_steam(SRC/'steam.png')

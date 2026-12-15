"""Render authored arm cels on the unchanged stock sprite at 4x."""
from PIL import Image, ImageDraw
from pathlib import Path
from math import cos,sin,pi
import json
assets=Path(__file__).resolve().parents[1]/'game/assets/fighter-illustration'
stem=assets/'chapolim-hd'
Q=4
W,H=192*Q,128*Q
meta=json.loads(stem.with_suffix('.json').read_text())
raw=Image.open(stem.with_suffix('.png')).convert('RGBA')
r=meta['frames']['idle-1']['frame'];s=meta['frames']['idle-1']['spriteSourceSize']
base=Image.new('RGBA',(W,H))
base.paste(raw.crop((r['x'],r['y'],r['x']+r['w'],r['y']+r['h'])),(s['x'],s['y']))
scale=lambda pt: tuple(round(v*Q) for v in pt)
near=[(81,85),(87,87),(85,93),(81.5,98),(81,106),(69,107),(68,96)]
far=[(98,91),(101,92),(115,100),(115,108),(99,107),(98,103),(96,98)]
one=base.copy();ImageDraw.Draw(one).polygon([scale(p) for p in near],fill=(0,0,0,0))
two=one.copy();ImageDraw.Draw(two).polygon([scale(p) for p in far],fill=(0,0,0,0))

def draw_arm(cel, points, is_far=False):
    d=ImageDraw.Draw(cel)
    def stroke(points,width,color):
        radius=width*Q/2
        d.line([scale(p) for p in points],fill=color,width=round(width*Q),joint='curve')
        for x,y in map(scale,points):
            d.ellipse((x-radius,y-radius,x+radius,y+radius),fill=color)
    stroke(points,6.8,'#50221c')
    stroke(points,5.25,'#991d19' if is_far else '#c61d16')
    stroke([(x-.7,y-1) for x,y in points],1.7,'#da311c' if is_far else '#f94a21')
    x,y=points[-1]
    d.ellipse((*scale((x-3.3,y-3.2)),*scale((x+3.2,y+3.2))),fill='#50271b')
    d.ellipse((*scale((x-2.6,y-2.6)),*scale((x+2.5,y+2.3))),fill='#d78254' if is_far else '#ea9662')
    d.ellipse((*scale((x-2.1,y-2.1)),*scale((x+1.6,y+.7))),fill='#f0a06c' if is_far else '#ffba83')

poses=[
 ('load',((84,90),(75,89),(74,82))),
 ('cock',((85,89),(76,86),(81,75))),
 ('lift',((86,90),(85,82),(94,74))),
 ('release',((88,90),(99,84),(110,83))),
 ('follow',((88,91),(100,92),(108,98))),
 ('reach',((87,91),(96,95),(109,94))),
 ('catch',((86,91),(96,96),(103,90))),
 ('gather',((84,91),(92,94),(102,95))),
]
def pack(entries,page_no):
    tex=Image.new('RGBA',(W*2,H*4)); frames={}
    for i,(name,cel) in enumerate(entries):
        x,y=(i%2)*W,(i//2)*H
        tex.paste(cel,(x,y))
        frames[name]={'frame':{'x':x,'y':y,'w':W,'h':H},'rotated':False,'trimmed':False,'spriteSourceSize':{'x':0,'y':0,'w':W,'h':H},'sourceSize':{'w':W,'h':H}}
        meta['variants'][name]=name;meta.setdefault('pageByFrame',{})[name]=page_no
    tex.save(assets/f'chapolim-hd-page{page_no}.png',optimize=True)
    (assets/f'chapolim-hd-page{page_no}.json').write_text(json.dumps({'frames':frames,'meta':{'size':{'w':W*2,'h':H*4},'scale':'1'}},separators=(',',':'))+'\n')
entries=[]
for key,points in poses:
    cel=one.copy();draw_arm(cel,points);entries.append(('throw-'+key,cel))
pack(entries,1)
entries=[]
# Keep both fists on the handle. The same pivot and angle grid are used in the game.
for i in range(16):
    t=i/15; a=(-143+163*t)*pi/180
    pivot=(88+19*t,79+19*t)
    point=lambda k:(pivot[0]+k*cos(a),pivot[1]+k*sin(a))
    n,f=point(-4.1),point(4.1)
    cel=two.copy()
    draw_arm(cel,((96,91),(99+10*t,83+16*t),f),True)
    draw_arm(cel,((85+2*t,90),(79+20*t,84+15*t),n))
    entries.append((f'mega-{i}',cel))
pack(entries[:8],2);pack(entries[8:],3)
stem.with_suffix('.json').write_text(json.dumps(meta,indent=2)+'\n')

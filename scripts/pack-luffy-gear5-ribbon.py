"""Crop the eight ImageGen ribbon cels and align their bottom arcs."""
from pathlib import Path
import sys
from PIL import Image
source = Image.open(sys.argv[1]).convert("RGBA")
cells=[]
for r in range(2):
    for c in range(4):
        crop=source.crop((round(c*source.width/4),round(r*source.height/2),
                          round((c+1)*source.width/4),round((r+1)*source.height/2)))
        a=crop.getchannel('A')
        crop.putalpha(a.point(lambda v: v if v>=34 else 0))
        rect=crop.getchannel('A').getbbox()
        if rect is None: raise ValueError(f"Empty frame {r*4+c}")
        cells.append(crop.crop(rect))
scale=min(136/max(im.width for im in cells),72/max(im.height for im in cells))
out=Image.new("RGBA",(144*4,80*2))
for i,frame in enumerate(cells):
    frame=frame.resize((round(frame.width*scale),round(frame.height*scale)),Image.Resampling.NEAREST)
    out.paste(frame,(i%4*144+(144-frame.width)//2,i//4*80+75-frame.height))
out.save(Path(__file__).resolve().parents[1]/'game/assets/powers/luffy-gear5-ribbon.png',optimize=True)

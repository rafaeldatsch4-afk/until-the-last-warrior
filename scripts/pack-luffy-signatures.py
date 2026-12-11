"""Pack generated sprite art for Jet Bazooka and Dawn Cymbal (Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw
from statistics import median
import sys
ROOT=Path(__file__).resolve().parents[1]/"game/assets/powers"
SRC=Path(sys.argv[1])

def unpack(file,cols,rows):
    source=Image.open(file).convert("RGBA")
    for r in range(rows):
        for c in range(cols):
            cel=source.crop((round(c*source.width/cols),round(r*source.height/rows),
                             round((c+1)*source.width/cols),round((r+1)*source.height/rows)))
            a=cel.getchannel('A').point(lambda x:x if x>=36 else 0)
            cel.putalpha(a)
            box=a.point(lambda x:255 if x>=124 else 0).getbbox()
            if box is None: raise ValueError((file,r,c))
            yield cel.crop(box)

palms=Image.new("RGBA",(384,96))
for i,im in enumerate(unpack(SRC/"palms.png",2,2)):
    # Their footings align at the wrist; in-engine the exact wrist is set by its socket.
    palms.paste(im.resize((96,96),Image.Resampling.NEAREST),(i*96,0))
palms.save(ROOT/"luffy-signature-palms.png",optimize=True)
poses=list(unpack(SRC/"poses.png",3,2))
for r,name in enumerate(["jet-bazooka","dawn-cymbal"]):
    items=poses[r*3:r*3+3]
    height=78 if r==0 else 82
    rate=height/median(im.height for im in items)
    atlas=Image.new("RGBA",(192*3,128))
    for i,im in enumerate(items):
        im=im.resize((round(im.width*rate),round(im.height*rate)),Image.Resampling.NEAREST)
        atlas.paste(im,(192*i+96-im.width//2,127-im.height))
    # On release the separate generated palm sprites replace the small
    # fingers from the cel. Keep the wrist and elbow for a clean attachment.
    matte=atlas.getchannel("A")
    draw=ImageDraw.Draw(matte)
    wrists=(((115,56,150,74),(121,74,150,92)),
            ((120,52,150,68),(116,72,150,90)))[r]
    for x1,y1,x2,y2 in wrists: draw.rectangle((192+x1,y1,192+x2,y2),fill=0)
    atlas.putalpha(matte)
    atlas.save(ROOT/f"luffy-{name}-pose.png",optimize=True)

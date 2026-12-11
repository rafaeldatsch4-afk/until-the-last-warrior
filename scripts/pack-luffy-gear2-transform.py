"""Pack the ImageGen hand-to-ground transformation cels without redrawing."""
from pathlib import Path
from statistics import median
from PIL import Image
import sys

input_sheet = Image.open(sys.argv[1]).convert("RGBA")
CEL_W,CEL_H=192,128
frames=[]
for row in range(2):
    for col in range(4):
        box=(round(col*input_sheet.width/4),round(row*input_sheet.height/2),
            round((col+1)*input_sheet.width/4),round((row+1)*input_sheet.height/2))
        im=input_sheet.crop(box)
        a=im.getchannel('A').point(lambda val: val if val>=40 else 0)
        im.putalpha(a)
        content=a.point(lambda v:255 if v>=130 else 0).getbbox()
        if content is None:
            raise ValueError(f"Missing transformation pose {row*4+col}")
        frames.append(im.crop(content))
factor=78/median([frames[0].height,frames[-1].height])
sheet=Image.new("RGBA",(CEL_W*4,CEL_H*2))
for i,im in enumerate(frames):
    im=im.resize((round(im.width*factor),round(im.height*factor)),Image.Resampling.NEAREST)
    if im.width>=CEL_W or im.height>=CEL_H:
        raise ValueError(f"Raster overflows Phaser cel {i}")
    x=CEL_W//2-im.width//2
    y=127-im.height
    sheet.paste(im,(i%4*CEL_W+x,i//4*CEL_H+y))
out=Path(__file__).resolve().parents[1]/"game/assets/powers/luffy-gear2-poses.png"
sheet.save(out,optimize=True)

"""Pack The World's four authored carry poses and their measured glove pivots."""
import json, sys
from pathlib import Path
from PIL import Image

src=Image.open(sys.argv[1]).convert('RGBA')
root=Path('game/assets/powers')
W,H=128,112
sheet=Image.new('RGBA',(W*4,H))
anchors=[]
# Guard, jump, diving carry and landing. Pivots are between the palms.
for i,(height,px,py) in enumerate([(80,.655,.098),(79,.489,.049),(69,.813,.577),(64,.777,.735)]):
 cel=src.crop((round(src.width*i/4),0,round(src.width*(i+1)/4),src.height))
 cel.putdata([(0,0,0,0) if r>g*1.35+18 and b>g*1.3+14 and r>95 and b>84 else (r,g,b,255) for r,g,b,a in cel.getdata()])
 cel=cel.crop(cel.getbbox())
 cel=cel.resize((round(cel.width*height/cel.height),height),Image.Resampling.NEAREST)
 x,y=(W-cel.width)//2,(H-cel.height)//2
 sheet.alpha_composite(cel,(i*W+x,y))
 anchors.append([round(x+cel.width*px,2),round(y+height*py,2)])
sheet.save(root/'dio-world-carry.png',optimize=True)
(root/'dio-world-grips.json').write_text(json.dumps(anchors,separators=(',',':'))+'\n')

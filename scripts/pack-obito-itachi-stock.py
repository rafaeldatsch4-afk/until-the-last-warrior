"""Preserve V7.21 pixel art; polish specific contacts and existing-source strike cels.
Run from the game repository after npm run generate:motion:
  python scripts/pack-obito-itachi-stock.py
Only optional visual assets are written. Battle logic, transforms and sockets are not edited.
"""
from pathlib import Path
import json
from PIL import Image
from hashlib import sha256

folder = Path("game/assets/fighter-motion-generated")
out = Path("game/assets/fighter-illustration")
out.mkdir(parents=True, exist_ok=True)
base = (192, 128)
scale = 4

def cel(png, entry):
    a, b = entry["frame"], entry["spriteSourceSize"]
    im = Image.new("RGBA", base)
    im.paste(png.crop((a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"])),
             (b["x"], b["y"]))
    return im

def keep_contact(im, x, y):
    """Smooth up to two pixel-rows at only the planted sole. Stock upper body stays byte-identical."""
    if not (124 <= y < 126): return im
    p = im.load()
    out = im.copy()
    q = out.load()
    xc = round(x)
    # The support contact may be a fractional rolling contact within the source frame.
    radius = 7
    for xx in range(max(0, xc - radius), min(base[0], xc + radius + 1)):
        # Keep the other foot, robe edge, or shaft farther from the actual support.
        taper = min(1, max(0, (radius + 1 - abs(xx - x)) / 3))
        for yy in range(120, 128):
            dy = round((126 - y) * taper * min(1, (yy - 120) / 5))
            q[xx, yy] = p[xx, yy - dy]
    return out

def warp_hand(src, root, target, tip, region, arm_only):
    """Short, localized wrist follow-through using only pixels already in the source cel."""
    a=src.load()
    out=src.copy()
    b=out.load()
    lo,hi=region
    # Nearest-neighbor along the sleeve to preserve the source game's pixel grid.
    for x in range(root+1, min(192, max(target,tip)+5)):
        u=min(1,(x-root)/max(1,target-root))
        sx=round(x-(target-tip)*u)
        if not 0<=sx<192:continue
        for y in range(lo,hi):
          yy=y-int(arm_only*u)
          if 0<=yy<128:b[x,y]=a[sx,yy]
    return out

def digest(im):
    return sha256(im.tobytes()).hexdigest()

for form in ("obito","obito_ssj","itachi","itachi_ssj"):
    data=json.loads((folder/(form+".json")).read_text())
    original=Image.open(folder/(form+".png")).convert("RGBA")
    cels={name:cel(original,f) for name,f in data["frames"].items()}
    variants, pieces, changes, seen = {}, {}, {}, {}
    def add(logical,key,pic):
        assert pic.size==base
        rgba=digest(pic)
        key=seen.setdefault(rgba,key)
        variants[logical]=key
        if key not in pieces:
            img=pic.resize((base[0]*scale,base[1]*scale),Image.Resampling.NEAREST)
            bbox=img.getchannel("A").getbbox()
            pieces[key] = (img.crop(bbox),bbox)
        return key

    # Drop the rejected illustration completely: keep exact source color and every
    # original signature overlay. Only map hand corrections and contacts that need them.
    for i,(x,y) in enumerate(data["contactGait"]["contacts"]):
        name="stride-"+str(i)
        original_cel=cels[name]
        new=keep_contact(original_cel,x,y)
        if digest(new)!=digest(original_cel):
            add(name,name,new)
            changes[name]={"contact":[x,y],"kind":"sole"}

    # The generic Ki callback fires at 150 ms, normally during the old punch-5 recoil frame.
    # Hold the same stock extended hand briefly for the active punch clip only. This avoids
    # changing the exact same punch-n cels when used by melee, idle, or another clip.
    hand=data["motions"]["punch"]
    for n in [4,5]:
        name=f"punch-{n}"
        if form=="itachi_ssj":
            # Whole original guardian cel, using the original long arm without a cut
            # across the silhouette of its shield or sword.
            new=warp_hand(cels["launch-5"],132,150,154,(63,80),6)
        else:
            # Hold the same entire original punch, then the game returns to ready.
            new=cels["punch-3"]
        add(f"punch:{n+1}:{name}",f"ki-hold-{n}",new)
        changes[f"punch:{n+1}:{name}"]={"socket":hand,"kind":"stock wrist"}

    # This long Susanoo cast is the only main release that misses its drawn contact.
    # Keep the original palette and entire outline apart from the last hand pixels.
    if form=="itachi_ssj":
        name="launch-5"
        pic=warp_hand(cels[name],145,155,153,(63,75),2)
        add(name,name,pic)
        changes[name]={"socket":data["motions"]["frames"][name],"kind":"stock sleeve adjustment"}

    # Shelf pack of small changed-only trims; no replacement of untouched source cels.
    pos={};x=y=2;row_h=0
    for name,(im,bbox) in sorted(pieces.items(),key=lambda p:-p[1][0].height):
        w,h=im.size
        if x+w+2>2048:x=2;y+=row_h+4;row_h=0
        assert y+h+2<=2048
        pos[name]=(x,y);x+=w+4;row_h=max(row_h,h)
    w=max(pos[n][0]+p[0].width+2 for n,p in pieces.items())
    h=max(pos[n][1]+p[0].height+2 for n,p in pieces.items())
    page=Image.new("RGBA",(w,h));frames={}
    for name,(im,bbox) in pieces.items():
        x,y=pos[name];cw,ch=im.size
        page.paste(im,(x,y))
        frames[name]={"frame":{"x":x,"y":y,"w":cw,"h":ch},"rotated":False,"trimmed":True,
          "spriteSourceSize":{"x":bbox[0],"y":bbox[1],"w":cw,"h":ch},"sourceSize":{"w":768,"h":512}}
    stem=form+"-hd"
    page.save(out/(stem+".webp"),lossless=True,exact=True,method=3)
    assert Image.open(out/(stem+".webp")).convert("RGBA").tobytes()==page.tobytes()
    (out/(stem+".json")).write_text(json.dumps({"frames":frames,
       "meta":{"image":stem+".webp","size":{"w":w,"h":h}},
       "variants":variants,"originalPixelPolish":changes},separators=(",",":"))+"\n")
    print(form,"logical corrections",len(variants),page.size, (out/(stem+".webp")).stat().st_size)

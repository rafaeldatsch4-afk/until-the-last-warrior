"""Crop rendered art into a 4x Phaser atlas; game animation geometry stays untouched."""
import argparse, json
from pathlib import Path
from PIL import Image

R=4
PAD=4
W=2048
SHEETS = {
 'movimento':(3,3, ['idle','breath','step-right','step-left','jump','fall','land','dash','hit']),
 'combate':(3,3,['punch-recoil','punch','kick-prepare','kick','dodge-entry','dodge-slip','dodge-exit','guard','ranged']),
 'energia':(5,2,['strain','cast-load','cast-shift','cast-fire','cast-recoil','spirit-lift','spirit-hold','spirit-shift','spirit-fire','spirit-recover']),
 'entrada':(2,2,['entry-0','entry-1','entry-2','entry-3']),
 'transicoes':(3,2,['slip-in','slip-out','punch-mid','punch-out','kick-out']),
}
REFS = {
'idle':'guard','breath':'idle-ui-breath','step-right':'walk-1','step-left':'walk-3',
'guard':'close','ranged':'ranged','strain':'strain',
'cast-load':'cast-carrega','cast-shift':'cast-conduz','cast-fire':'cast-dispara','cast-recoil':'cast-recolhe',
'jump':'salto','fall':'queda','land':'pouso','dash':'dash','hit':'dano',
'punch-recoil':'recoil','punch':'punch','kick-prepare':'kick-prepare','kick':'kick-impact',
'dodge-entry':'dodge-entrada','dodge-slip':'dodge-desvio','dodge-exit':'dodge-retorno',
'slip-in':'dodge-retorno','slip-out':'dodge-retorno',
'punch-mid':'punch','punch-out':'recoil','kick-out':'kick-prepare',
}
SPIRIT = {'spirit-lift':'levanta','spirit-hold':'carrega','spirit-shift':'transfere','spirit-fire':'solta','spirit-recover':'recupera'}
def get_sprites(file, cols, rows, keys):
    image=Image.open(file).convert('RGBA')
    for i,name in enumerate(keys):
        x,y=i%cols,i//cols
        cell=image.crop((round(x*image.width/cols),round(y*image.height/rows),
                         round((x+1)*image.width/cols),round((y+1)*image.height/rows)))
        alpha=cell.getchannel('A')
        core=alpha.point(lambda a:255 if a>=184 else 0)
        box=core.getbbox()
        if box is None:
            raise ValueError(f'{name} is missing')
        # A small transparent matte removes generator fringe without softening linework.
        cell.putalpha(alpha.point(lambda a: max(0,min(255,round((a-36)*255/202)))))
        region=tuple(max(0,n-2) if j<2 else min(cell.size[j%2],n+2) for j,n in enumerate(box))
        yield name,cell.crop(region)
def main():
    p=argparse.ArgumentParser()
    p.add_argument('game',type=Path)
    for s in SHEETS: p.add_argument(f'--{s}', type=Path,required=s not in ('transicoes','entrada'))
    p.add_argument('--preview',type=Path)
    args=p.parse_args()
    orig=args.game/'game/assets/fighter-motion-generated/goku_ui.json'
    logical=json.loads(orig.read_text())['frames']
    out=args.game/'game/assets/goku-ui-hd'
    out.mkdir(exist_ok=True)
    boxes,art={},{}
    for sheet,spec in SHEETS.items():
        file=getattr(args,sheet)
        if not file: continue
        for name,image in get_sprites(file,*spec):
            key='goku-spirit-'+SPIRIT[name] if name in SPIRIT else 'restored-goku-'+('guard' if name.startswith('entry-') else REFS[name])
            b=logical[key]['spriteSourceSize'].copy()
            if name=='punch-mid': b.update(w=47)
            if name=='punch-out': b.update(w=36)
            if name=='slip-in': b.update(x=75,y=65,w=34,h=62)
            if name=='slip-out': b.update(x=77,y=66,w=32,h=61)
            if name=='kick-out': b.update(x=76,w=42)
            if name=='entry-0': b.update(y=64,h=63)
            if name=='entry-1': b.update(y=62,h=65)
            image=image.resize((b['w']*R,b['h']*R),Image.Resampling.LANCZOS)
            boxes[name]=b; art[name]=image
    def signature(frame):
        a=frame['frame']
        return tuple(a[k] for k in ('x','y','w','h'))
    rect_art={signature(logical['restored-goku-'+lname]):name for name,lname in REFS.items()
              if name in art and name not in ('punch-mid','punch-out','kick-out','slip-in','slip-out')}
    rect_art.update({signature(logical['goku-spirit-'+lname]):name for name,lname in SPIRIT.items()})
    rect_art[signature(logical['restored-goku-walk-0'])]='idle'
    rect_art[signature(logical['restored-goku-walk-2'])]='breath'
    rect_art[signature(logical['restored-goku-idle-ui'])]='idle'
    aliases={k:rect_art[signature(f)] for k,f in logical.items() if signature(f) in rect_art}
    aliases.update({f'classic-{i}': name for i,name in enumerate(['idle','breath','idle','breath','step-right','idle','step-left','breath','punch','kick','guard','cast-fire','spirit-lift','dash','dash','idle'])})
    aliases.update({f'{k}':name for k,name in {
      'goku-punch-2':'punch-mid','goku-punch-4':'punch-out','goku-kick-4':'kick-out',
      'combo-1-2':'punch-mid','combo-1-4':'punch-out','combo-2-4':'kick-out',
      'combo-3-2':'punch-mid','combo-3-4':'punch-out',
      'hd-slip-in':'slip-in','hd-slip-out':'slip-out',
    }.items() if name in art})
    aliases.update({'hd-'+name:name for name in art if name.startswith('entry-')})
    for key in logical:
        if key in aliases: continue
        for prefix,fallback in [('walk-','idle'),('charge-','strain'),('punch-','punch-recoil'),('kick-','kick-prepare'),('genki-','spirit-hold'),('special-','cast-load')]:
            if key.startswith(prefix):
                aliases[key]=fallback;break
    x=y=row=0; coordinates={}
    for name,image in sorted(art.items(),key=lambda e:-e[1].height):
        if x+image.width+PAD*2>W: y+=row; x=row=0
        coordinates[name]=(x+PAD,y+PAD)
        x+=image.width+PAD*2; row=max(row,image.height+PAD*2)
    h=y+row
    assert h<=2048
    image=Image.new('RGBA',(W,h))
    frames={}
    for name,(x,y) in coordinates.items():
        a=art[name]; b=boxes[name]; w,h=a.size
        image.paste(a,(x,y))
        frames[name]=dict(frame=dict(x=x,y=y,w=w,h=h),rotated=False,trimmed=True,
                    spriteSourceSize=dict(x=b['x']*R,y=b['y']*R,w=w,h=h),
                    sourceSize=dict(w=192*R,h=128*R))
    image.save(out/'atlas.png',optimize=True)
    w,h=image.size
    (out/'atlas.json').write_text(json.dumps(dict(frames=frames,variants=aliases,meta=dict(image='atlas.png',size=dict(w=w,h=h),scale='1')),indent=2)+'\n')
    if args.preview:
        image.thumbnail((1024,1024))
        bg=Image.new('RGBA',image.size,'#283345')
        bg.alpha_composite(image);bg.convert('RGB').save(args.preview)
    print(len(art),len(aliases),f'{w}×{h}')
if __name__=='__main__':
    main()

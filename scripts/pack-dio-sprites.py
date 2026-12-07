"""Pack original DIO / The World pixel cels for the roster and combat atlases.
Run from the repository root. To re-extract artwork, supply the two original sheets.
Normal rebuild: python scripts/pack-dio-sprites.py (Pillow required).
"""
import json, math, sys
from pathlib import Path
from PIL import Image

A=Path('game/assets')
C=Path('docs/art/dio/keys.png')
W,H=192,128
names=['guarded','step_a','step_b','punch','cross','raise','world','world_punch','world_wind','roller']
heights=[66,65,65,66,65,74,78,76,74,62]
def crop(im,box,height):
 im=im.crop(box).convert('RGBA')
 im.putdata([ (0,0,0,0) if r>g*1.35+18 and b>g*1.3+14 and r>95 and b>84 else (r,g,b,255)
    for r,g,b,a in im.getdata() ])
 im=im.crop(im.getbbox())
 return im.resize((round(im.width*height/im.height),height),Image.Resampling.NEAREST)
if len(sys.argv)==3:
 body,stand=(Image.open(f) for f in sys.argv[1:])
 strips=Image.new('RGBA',(6*112,2*84))
 for n in range(10):
  im=body if n<6 else stand
  c=n%3
  row=n//3 if n<6 else (0 if n<9 else 1)
  split=round(im.height*(.47 if n<6 else .50))
  cel=crop(im,(round(c*im.width/3),0 if row==0 else split,round((c+1)*im.width/3),split if row==0 else im.height),heights[n])
  strips.alpha_composite(cel,(n%6*112,n//6*84))
 strips.save(C,optimize=True)
K=Image.open(C).convert('RGBA')
keys={}
for n,name in enumerate(names):
 sub=K.crop((n%6*112,n//6*84,(n%6+1)*112,(n//6+1)*84))
 keys[name]=sub.crop(sub.getbbox())
keys['roller'].save(A/'powers/dio-road-roller.png',optimize=True)
def p(name='guarded',dx=0,dy=0,bob=0,stand='world'):
 return (name,dx,dy,bob,stand)
walk=[p(('step_a' if i<9 else 'step_b') if i%9 in [0,1,2,7,8] else 'guarded',
       0,0,round(math.sin(i*math.tau/9)*1.4)) for i in range(18)]
punch=[p(),p('cross'),p('guarded',-1),p('punch',0,0,0,'world_punch'),p('punch',-2,0,-1,'world_punch'),p()]
special=[p(),p('cross',0,0,0,'world_wind'),p('raise',0,0,0,'world_wind'),p('punch',1,0,0,'world_punch'),p('punch',-1),p()]
launch=[p(),p('cross'),p('raise',-1,0,0,'world_wind'),p('raise',1,0,0,'world_wind'),p('punch',2,0,0,'world_punch'),p('punch',1,0,0,'world_punch'),p('punch'),p('cross'),p()]
tracks={
 'idle':[p(bob=x) for x in (0,0,1,1,0,-1)],
 'walk':walk, 'punch':punch,
 'kick':[p(),p('cross'),p('step_a',0,0,-1),p('step_b',4,0,0,'world_punch'),p('step_a',-1),p()],
 'charge':[p(),p('cross'),p('cross',0,0,1,'world_wind'),p('raise',0,0,-1,'world_wind'),p('raise',0,0,0,'world_wind'),p('cross',0,0,0,'world_wind')],
 'special':special, 'launch':launch,
 'defend':[p(),p('cross'),p('cross',0,0,-1),p('cross',0,0,1)],
 'jump':[p('cross'),p('step_a',0,-5),p('step_b',0,-7),p('step_a',0,-4)],
 'fall':[p('step_b',0,-6),p('step_a',0,-3),p('cross')],
 'land':[p('cross',0,0,-1),p('cross'),p()],
 'dash':[p('cross'),p('step_a',3,0,-2),p('step_b',2,0,-1),p()],
 'hit':[p('cross',-3),p('cross',-2,0,-1),p()],
 'transform':[p(),p('cross'),p('raise'),p('raise',0,-2),p('raise')],
 'roller':[p('cross'),p('raise',0,0,0,'world_wind'),p('raise',0,-1,0,'world_wind'),p('punch',1,0,0,'world_punch'),p('punch'),p()],
}
def compose(pose,formed):
 name,dx,dy,bob,stand=pose
 pix=Image.new('RGBA',(W,H))
 base=keys[name]
 # A subtle torso compression changes breathing/stride without moving the sole.
 if bob:
  split=round(base.height*.62)
  top=base.crop((0,0,base.width,split)).resize((base.width,split+bob),Image.Resampling.NEAREST)
  lower=base.crop((0,split,base.width,base.height))
  base=Image.new('RGBA',(base.width,base.height+bob))
  base.alpha_composite(top,(0,0))
  base.alpha_composite(lower,(0,top.height))
 # Keep the hip axis fixed through long-reach frames; the extended fist is extra width.
 left=96-round(base.width*({'punch':.37,'step_a':.49,'step_b':.5}.get(name,.5)))+dx
 if formed:
  core=keys[stand]
  # A distinct, fixed rear anchor for both idle and attacks. The Stand no
  # longer shifts into DIO when a silhouette changes width.
  core=core.resize((round(core.width*.9),round(core.height*.9)),Image.Resampling.NEAREST)
  x=68-round(core.width*(.35 if stand=='world_punch' else .48))+dx
  pix.alpha_composite(core,(x,106-core.height+dy+bob))
 pix.alpha_composite(base,(left,127-base.height+dy+bob))
 if formed and stand=='world_punch':
  hand=(min(169,x+keys[stand].width-2),51+dy+bob)
 else:
  hand=(min(169,left+base.width-2),127-base.height+round(base.height*(.23 if name=='punch' else .39))+dy+bob)
 return pix, hand
for form in ('dio','dio_ssj'):
 formed=form.endswith('_ssj')
 frames={}; motions={}; refs=[]; x=y=maxh=0
 for action,poses in tracks.items():
  for i,pose in enumerate(poses):
   name=f'{action}-{i}'
   pix,hand=compose(pose,formed and action!="roller")
   l,t,r,b=pix.getbbox(); w,h=r-l,b-t
   if x+w>512: x=0; y+=maxh+1; maxh=0
   frames[name]={'frame':{'x':x,'y':y,'w':w,'h':h},'rotated':False,'trimmed':True,'spriteSourceSize':{'x':l,'y':t,'w':w,'h':h},'sourceSize':{'w':W,'h':H}}
   refs.append((pix.crop((l,t,r,b)),(x,y))); motions[name]=hand
   x+=w+1; maxh=max(maxh,h)
 atlas=Image.new('RGBA',(512,y+maxh))
 for im,point in refs: atlas.alpha_composite(im,point)
 atlas.save(A/f'fighter-motion/{form}.png',optimize=True)
 contacts=[]
 for pose in walk:
  im=compose(pose,False)[0].getchannel('A')
  for y0 in range(H-1,69,-1):
   line=[x0 for x0 in range(1,W-1) if im.getpixel((x0,y0))>128 and (im.getpixel((x0-1,y0))+im.getpixel((x0+1,y0)))>180]
   if len(line)<3: continue
   sole=[x0 for x0 in range(W) if any(im.getpixel((x0,u))>128 for u in range(y0-3,y0+1))]
   gaps=[(sole[i]-sole[i-1],i) for i in range(1,len(sole))]
   gap,split=max(gaps,default=(0,0))
   contacts.append([(sole[0]+sole[split-1])/2,(sole[split]+sole[-1])/2,y0] if gap>3 else [(sole[0]+sole[-1])/2]*2+[y0])
   break
 (A/f'fighter-motion/{form}.json').write_text(json.dumps({'frames':frames,'meta':{'image':form+'.png'},'motions':{'punch':motions['punch-3'],'windup':motions['launch-2'],'special':motions['launch-5'],'frames':motions},'walk':contacts,'smoothWalk':True},separators=(',',':')))
 roster=Image.new('RGBA',(W*12,H))
 for i,pose in enumerate([p(),p(bob=1),p(),p(bob=-1),walk[0],walk[4],walk[9],walk[13],punch[3],p('step_b'),p('cross'),p('raise')]):
  roster.alpha_composite(compose(pose,formed)[0],(i*W,0))
 roster.save(A/f'roster/{form}-v1.png',optimize=True)
 print(form,len(frames),'cels')

"""Exercise all six moves in the real game and capture their sprite choreography."""
from pathlib import Path
import os, sys, json
from playwright.sync_api import sync_playwright

URL=sys.argv[1]
OUT=Path('luffy-special-preview');OUT.mkdir(exist_ok=True)
START="""()=>{const g=window.gameInstance;const s=g.registry.get('gameState');
 s.gameMode='local_pvp';s.selectedArena='arena_city';
 s.p1CharacterId=s.characters.find(c=>c.key==='luffy').id;
 s.p2CharacterId=s.characters.find(c=>c.key==='goku').id;
 g.scene.stop('MenuScene');g.scene.start('BattleScene');}"""
def battle(p,js): return p.evaluate("()=>{const b=window.gameInstance.scene.getScene('BattleScene');"+js+"}")
def wait(p,expression,timeout=12500):
    p.wait_for_function("()=>{const b=window.gameInstance.scene.getScene('BattleScene');return "+expression+"}",timeout=timeout)
def hold(p,key,ms):
    p.keyboard.down(key);p.wait_for_timeout(ms);p.keyboard.up(key)
def effect(name): return "b.children.list.some(x=>x.name==='"+name+"')"
def place(p,x=960,reverse=False,ki=100):
    origin=640 if not reverse else 1290
    battle(p,f"b.player.x={origin};b.enemy.x={x};b.playerKi={ki};b.enemyHp=b.enemyMaxHp;b.p2InvulnerableUntil=0;b.p2StunnedUntil=0;b.p1LastHitTime=-10000;b.p1HitCombo=0;")
def cast(p,super=False):
    hold(p,'v',910 if super else 95)
def transform(p,level):
    battle(p,"b.playerKi=100")
    hold(p,'x',110)
    wait(p,f"b.playerTransformLevel==={level} && !b.p1ActionActive")
def timer(p): return p.evaluate("()=>Math.round(performance.now()-window.luffyCapture.t)")
def shot(p,i):
    p.locator('canvas').first.screenshot(path=OUT/(i+'.png'))
def hp(p):
    return battle(p,"return [b.enemyHp,b.enemyMaxHp,b.playerKi]")
def move(p,super,tag,damage,label,photo,marks,x=960):
    place(p,x,ki=100 if super else 50)
    if marks is not None: marks.append([timer(p),label])
    cast(p,super)
    wait(p,effect(tag))
    if photo: shot(p,photo)
    wait(p,"!b.p1ActionActive")
    h,maxh,ki=hp(p)
    assert maxh-h==damage,(label,maxh-h,damage)
    assert ki<5,(label,ki)
    assert not battle(p,"return "+effect(tag)),label
    assert not battle(p,"return "+effect('luffy-gear2-steam')),label
    p.wait_for_timeout(235)

with sync_playwright() as r:
    b=r.chromium.launch(executable_path=os.environ['CHROME_PATH'],
       args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl'])
    p=b.new_page(viewport={'width':960,'height':540},accept_downloads=True)
    p.route('https://**/*',lambda route:route.fulfill(path=os.environ['TAILWIND'],content_type='application/javascript')
      if 'cdn.tailwindcss.com' in route.request.url and os.getenv('TAILWIND') else route.abort())
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(URL,wait_until='domcontentloaded')
    p.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')",timeout=36000)
    p.evaluate(START)
    wait(p,"b.scene.isActive() && b.playerData?.key==='luffy' && b.player.active")
    p.wait_for_timeout(3300)
    p.evaluate("""()=>{const c=document.querySelector('canvas');
       let m=new MediaRecorder(c.captureStream(30),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3000000});
       window.luffyCapture={m,t:performance.now(),chunks:[]};
       m.ondataavailable=e=>e.data.size&&window.luffyCapture.chunks.push(e.data);m.start(100);}
    """)
    marks=[]
    battle(p,"""window.luffyBase={checks:0,seen:{},contacts:{},shoulders:{},roots:{},overshoots:[],issues:[]};
      b.events.on('postupdate',()=>{if(b.playerTransformLevel!==0) return;
        const effect=b.children.list.find(o=>/^luffy-elastic-(jab|special|super)$/.test(o.name));
        if(!effect) return;
        const vis=b.children.list.filter(o=>o.name==='luffy-elastic-fist'&&o.visible);
        if(!vis.length) return;
        window.luffyBase.checks++;
        const key=effect.name+(b.player.flipX?'-left':'-right');
        window.luffyBase.seen[key]=(window.luffyBase.seen[key]||0)+1;
        if(effect.name==='luffy-elastic-super' && vis.length===1 && Math.abs(b.player.y-b.enemy.y)<2) {
          const fist=vis[0], side=b.player.flipX?-1:1;
          const remaining=(b.enemy.x-fist.x)*side;
          const height=Math.abs(b.enemy.y+68-fist.y);
          if(remaining<fist.displayWidth/2) window.luffyBase.overshoots.push([key,remaining,height]);
          const stroke=fist.getData('stroke'),rear=stroke%2===1;
          const arm=rear?'right':'left', suffix=rear?'rear-':'';
          const seam=b.getHandPosition(true);
          const lineY=seam.y-(rear?1.5*Math.abs(b.player.scaleY):0);
          const parts=b.children.list.filter(o=>o.name==='luffy-barrage-arm'&&o.visible);
          const shoulder=b.children.list.find(o=>o.name==='luffy-barrage-shoulder'&&o.visible);
          const left=parts[0] ? parts[0].x-side*parts[0].displayWidth/2 : -999;
          if(!shoulder || Math.abs((shoulder.x+side*62* Math.abs(b.player.scaleX))-left)>2.1) {
             window.luffyBase.issues.push([key,'shoulder join',left,shoulder?.x]);
          } else {
             ((window.luffyBase.shoulders[key]??={})[stroke]??=[]).push([(shoulder.x-b.player.x)*side,(fist.x-b.player.x)*side]);
             (window.luffyBase.roots[key]??=[]).push(b.player.x);
          }
          if(parts.length!==1 || Math.abs(parts[0].y-lineY)>0.05 ||
             Math.abs(Math.sin(parts[0].rotation))>0.001 ||
             Math.abs(fist.y-lineY)>0.05 ||
             fist.frame.name!==('elastic-barrage-'+suffix+'fist') || fist.getData('arm')!==arm ||
             parts[0].frame.name!==('elastic-barrage-'+suffix+'swatch') ||
             shoulder?.frame.name!==('elastic-barrage-'+suffix+'body-4') ||
             parts[0].texture!==b.player.texture || fist.texture!==b.player.texture ||
             Math.abs(parts[0].displayHeight-(rear?7:10)*Math.abs(b.player.scaleY))>0.05) {
            window.luffyBase.issues.push([key,'not straight',parts.length]);
          }
          if(remaining<=38 && remaining>=fist.displayWidth/2 && height<=38) {
            (window.luffyBase.contacts[key]??={})[fist.getData('stroke')]=true;
          }
        }
        if(vis.length!==1 || b.player.frame.name!==(effect.name==='luffy-elastic-super'?'elastic-barrage-lower':'elastic-release') ||
           !b.player.frame.trimmed || b.player.frame.realWidth!==192) {
           window.luffyBase.issues.push([key,vis.length,b.player.frame.name,b.player.frame.realWidth]);
        }
      });""")
    place(p,755,ki=0)
    marks.append([timer(p),'BASE · COMBO DE PERTO'])
    for i,damage in enumerate([10,11,19],start=1):
        battle(p,f"b.enemy.x=755;b.p2InvulnerableUntil=0;b.p2StunnedUntil=0;b.p1LastHitTime=-10000;b.p1HitCombo=0;")
        before=hp(p)[0]
        hold(p,'e',45)
        wait(p,f"b.player.anims.currentAnim?.key==='luffy_combo{i}'")
        wait(p,"!b.p1ActionActive")
        assert before-hp(p)[0]==damage,(i,before,hp(p))
        p.wait_for_timeout(95)
    battle(p,"b.enemy.x=813;b.enemyHp=b.enemyMaxHp;b.p2InvulnerableUntil=0;b.p2StunnedUntil=0;b.playerKi=30;b.p1LastHitTime=-10000;b.p1HitCombo=0")
    marks.append([timer(p),'BASE · ATAQUE ELÁSTICO RÁPIDO'])
    hold(p,'c',36);wait(p,effect('luffy-elastic-jab'));wait(p,"!b.p1ActionActive")
    assert hp(p)[1]-hp(p)[0]==12,hp(p)
    p.wait_for_timeout(175)
    move(p,False,'luffy-elastic-special',32,'BASE · PISTOLA DE BORRACHA · 50 KI',None,marks)
    move(p,True,'luffy-elastic-super',57,'BASE · METRALHADORA · 100 KI',None,marks)
    place(p,955,reverse=True,ki=100)
    marks.append([timer(p),'BASE · VISTA DO OUTRO LADO'])
    cast(p,True);wait(p,effect('luffy-elastic-super'));wait(p,"!b.p1ActionActive")
    assert hp(p)[1]-hp(p)[0]==57,hp(p)
    report=p.evaluate("window.luffyBase")
    assert not report['issues'],report['issues'][:10]
    assert not report['overshoots'],report['overshoots'][:10]
    for side in ['left','right']:
        assert set(report['contacts']['luffy-elastic-super-'+side])==set('012345'),report
        key='luffy-elastic-super-'+side
        assert max(report['roots'][key])-min(report['roots'][key])<.05,report['roots']
        assert len(report['shoulders'][key])==6,report
        observed_outward=False
        for samples in report['shoulders'][key].values():
            shoulders=[x[0] for x in samples]
            i=shoulders.index(max(shoulders))
            # At contact a 60 Hz frame may skip the short outward segment;
            # preserve a per-stroke excursion check and a visible outward sample.
            assert max(shoulders)-min(shoulders)>6,samples
            observed_outward|=i>0 and shoulders[i]-shoulders[0]>6
            for (s0,f0),(s1,f1) in zip(samples,samples[1:]):
                assert (s1-s0)*(f1-f0) >= -.02,samples
                if abs(f1-f0)<.05:
                    assert abs(s1-s0)<.05,samples
        assert observed_outward,report['shoulders'][key]
    assert set(report['seen'])=={'luffy-elastic-jab-right','luffy-elastic-special-right',
        'luffy-elastic-super-right','luffy-elastic-super-left'},report
    print('Base: three melee contacts; short and long elastic strikes replace the fist in both directions',report,flush=True)
    p.wait_for_timeout(160)
    marks.append([timer(p),'GEAR 2']);transform(p,1)
    move(p,False,'luffy-elastic-special',38,'GEAR 2 · PISTOLA A JATO · 50 KI',None,marks)
    move(p,True,'luffy-jet-bazooka',68,'GEAR 2 · JET BAZOOKA · 100 KI','jet-bazooka',marks)
    marks.append([timer(p),'GEAR 5']);transform(p,2)
    palette=battle(p,"""const read=(key,w,h)=>{
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d');ctx.drawImage(b.textures.get(key).getSourceImage(),0,0);
      return ctx.getImageData(0,0,w,h).data;
    };
    const free=read('luffy-bajrang-free-arm',18,24), old=read('luffy-gear5-limbs',384,80),
          newArt=read('luffy-bajrang-palette',384,80);
    const skin=(data,width,height,xmax)=>{
      const samples=[];
      for(let y=0;y<height;y++)for(let x=0;x<xmax;x++){
        const i=(y*width+x)*4;
        const [r,g,blue,a]=data.subarray(i,i+4);
        if(a>200&&r>=180&&r>g+10&&g>blue+10)samples.push(g);
      }
      return samples.sort((a,c)=>a-c)[Math.floor(samples.length/2)];
    };
    let unchanged=true;
    for(let y=0;y<80;y++)for(let x=0;x<384;x++){
      const i=(y*384+x)*4;
      if(old[i+3]!==newArt[i+3] || (x>=128 && [0,1,2].some(c=>old[i+c]!==newArt[i+c])))unchanged=false;
    }
    return [skin(free,18,24,18),skin(old,384,80,128),skin(newArt,384,80,128),unchanged];""")
    assert palette[3] and abs(palette[0]-palette[2])<=4 and abs(palette[0]-palette[1])>14,palette
    print('Bajrang: skin matches the free arm; Haki pixels and silhouette are unchanged.',flush=True)
    battle(p,"""window.gear5={cymbal:[],bajrang:[],issues:[]};
      b.events.on('postupdate',()=>{if(b.playerTransformLevel!==2)return;
        const children=b.children.list;
        const cymbal=children.some(o=>o.name==='luffy-dawn-cymbal');
        if(!cymbal&&!children.some(o=>o.name==='luffy-elastic-super'))return;
        if(cymbal){
          const limbs=children.filter(o=>o.name==='luffy-dawn-cymbal-limb').sort((a,b)=>a.getData('limb')-b.getData('limb'));
          if(limbs.length!==2 || children.some(o=>/^luffy-dawn-cymbal-(palm|arm)$/.test(o.name))){
            window.gear5.issues.push(['cymbal','expected exactly two continuous limbs']);
            return;
          }
          for(const limb of limbs){
            const {from,hand,join}=limb.getData('pose');
            const angle=Math.atan2(hand.y-from.y,hand.x-from.x);
            if(Math.abs(limb.rotation-angle)>1e-4 || Math.cos(angle)*(b.player.flipX?-1:1)<.65)
              window.gear5.issues.push(['cymbal','incorrect direction']);
            const ctx=limb.texture.context, x=Math.round(limb.texture.width*join);
            const y=Math.floor(limb.texture.height*.55);
            for(let j=-3;j<=3;j++){
              const rgba=ctx.getImageData(x+j,y,1,1).data;
              if(rgba[3]<200 || rgba[0]<120) window.gear5.issues.push(['cymbal','broken skin at wrist',j,[...rgba]]);
            }
          }
          if(!(b.enemy.depth<limbs[0].depth && limbs[0].depth<limbs[1].depth))
            window.gear5.issues.push(['cymbal','incoherent overlap']);
          if(children.some(o=>o.name.startsWith('luffy-gear5-shoulder-') && o.depth<=limbs[1].depth))
            window.gear5.issues.push(['cymbal','arm covers the shoulder cuff']);
          const poses=limbs.map(l=>l.getData('pose'));
          const capture=window.gear5.cymbal;
          const prior=capture.findLast(s=>s[0]===b.player.flipX);
          if(prior && prior[6]>b.enemyHp){
            window.gear5.stills??={};
            const side=b.player.flipX?'left':'right';
            b.game.events.once('postrender',()=>window.gear5.stills[side]=b.game.canvas.toDataURL());
          }
          capture.push([b.player.flipX,0,0,b.player.x,0,0,b.enemyHp,0,
            poses.map(x=>[x.hand.x,x.hand.y]),b.enemy.x,b.enemy.depth,limbs[0].depth,b.enemy.y]);
          return;
        }
        const limbs=children.filter(o=>o.name==='luffy-bajrang-limb');
        if(limbs.length!==1 || children.some(o=>o.name==='luffy-bajrang-arm'||o.name==='luffy-elastic-fist')){
          window.gear5.issues.push(['bajrang','expected one single-piece limb']);
          return;
        }
        const limb=limbs[0];
        const {shoulder,fist,fistWidth,join,centerY}=limb.getData('pose');
        const free=children.filter(o=>o.name==='luffy-bajrang-free-arm');
        const rear=free[0];
        if(free.length!==1 || !rear.visible || rear.flipX!==b.player.flipX ||
            rear.depth<=limb.depth || rear.displayWidth/Math.abs(b.player.scaleX)>20 ||
            Math.hypot(rear.x-rear.getData('shoulder').x,rear.y-rear.getData('shoulder').y)>38 ||
            (rear.x-shoulder.x)*(b.player.flipX?-1:1)>-10)
          window.gear5.issues.push(['bajrang','free arm',free.length,rear?.visible,rear?.flipX,b.player.flipX,rear?.depth,limb.depth,rear?.displayWidth,Math.hypot(rear.x-rear.getData('shoulder').x,rear.y-rear.getData('shoulder').y),(rear.x-shoulder.x)*(b.player.flipX?-1:1)]);
        const ctx=limb.texture.context;
        for(let j=-2;j<=2;j++){
          const rgba=ctx.getImageData(join+j,centerY,1,1).data;
          if(rgba[3]<200 || (j>=0 && rgba[0]>110))
            window.gear5.issues.push(['bajrang','broken Haki cuff',j,[...rgba]]);
        }
        if (limb.flipY!==b.player.flipX || Math.abs(limb.rotation-Math.atan2(fist.y-shoulder.y,fist.x-shoulder.x))>1e-4 ||
            children.some(o=>o.name.startsWith('luffy-gear5-shoulder-') && o.depth<=limb.depth))
          window.gear5.issues.push(['bajrang','limb orientation or shoulder layering']);
        const capture=window.gear5.bajrang;
        const prior=capture.findLast(s=>s[0]===b.player.flipX);
        if(prior && prior[6]>b.enemyHp){
          window.gear5.stills??={};
          const side=b.player.flipX?'left':'right';
          b.game.events.once('postrender',()=>window.gear5.stills['bajrang-'+side]=b.game.canvas.toDataURL());
        }
        capture.push([b.player.flipX,fist.y,fist.y,b.player.x,fist.x,fist.y,b.enemyHp,fistWidth]);
      });""")
    move(p,False,'luffy-dawn-cymbal',51,'GEAR 5 · DAWN CYMBAL · 50 KI','dawn-cymbal',marks)
    move(p,True,'luffy-elastic-super',82,'GEAR 5 · PUNHO BAJRANG · 100 KI','punho-bajrang',marks)
    for super,tag,damage,label in [(False,'luffy-dawn-cymbal',51,'DAWN CYMBAL · ESPELHADO'),
                                  (True,'luffy-elastic-super',82,'PUNHO BAJRANG · ESPELHADO')]:
        place(p,970,reverse=True,ki=100 if super else 50)
        marks.append([timer(p),label])
        cast(p,super);wait(p,effect(tag));wait(p,"!b.p1ActionActive")
        assert hp(p)[1]-hp(p)[0]==damage,hp(p)
        assert not battle(p,"return b.children.list.some(o=>o.name.startsWith('luffy-gear5-shoulder-') || o.name==='luffy-bajrang-free-arm')")
        p.wait_for_timeout(180)
    rig=p.evaluate("window.gear5")
    from base64 import b64decode
    assert set(rig.get('stills', {}))=={'left','right','bajrang-left','bajrang-right'}
    for side,data in rig['stills'].items():
        name=side if side.startswith('bajrang-') else 'cymbal-'+side
        (OUT/(name+'-contact.png')).write_bytes(b64decode(data.split(',',1)[1]))
    assert not rig['issues'],rig['issues'][:12]
    for name in ('bajrang','cymbal'):
      for side in (False,True):
        samples=[x for x in rig[name] if x[0]==side]
        assert len(samples)>7 and len({x[3] for x in samples})==1,(name,side,samples)
        if name=='bajrang':
          assert max(x[1] for x in samples)-min(x[1] for x in samples)>50,(name,side,samples)
          crest=min(range(len(samples)),key=lambda i:samples[i][1])
          contact=next(i for i,x in enumerate(samples) if x[6]<samples[0][6])
          assert crest<contact and samples[contact][5]-samples[crest][5]>65,(name,side,samples)
          assert abs(samples[contact][4]-samples[crest][4])<55,(name,side,samples)
          assert samples[crest][7]>130 and samples[-1][7]<samples[crest][7],samples
        else:
          gaps=[abs(x[8][0][0]-x[8][1][0]) for x in samples]
          opened=gaps.index(max(gaps))
          impact=next(i for i,x in enumerate(samples) if x[6]<samples[0][6])
          assert opened<impact and gaps[opened]>150 and 72<gaps[impact]<84,(side,gaps)
          # Damage is shown between two opposed palms, side by side and
          # not above/below. Both wrists remain readable over the target.
          far,near=samples[impact][8]
          signed=-1 if side else 1
          locked=(far[0]+near[0])/2
          assert (far[0]-locked)*signed>15 and (near[0]-locked)*signed<-15,(side,far,near)
          assert abs(far[1]-near[1])<5,(side,far,near)
          assert abs((far[1]+near[1])/2-samples[impact][12]-92)<4,(far,near)
          assert abs(locked-samples[impact][9])<26,(side,far,near)
          assert samples[impact][10]<samples[impact][11],(side,far,near)
    print("Gear 5: Cymbal wrists and Bajrang Haki cuff stay continuous on both sides.",flush=True)
    with p.expect_download(timeout=15000) as d:
        p.evaluate("""()=>{const {m,chunks}=window.luffyCapture;m.onstop=()=>{
          const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));
          a.download='luffy-especiais.webm';a.click();};m.stop();}""")
    d.value.save_as(OUT/'luffy-especiais.webm')
    (OUT/'marks.json').write_text(json.dumps(marks,ensure_ascii=False,indent=2))
    # Aim is locked before the hands meet; the opponent can leave the reach.
    place(p,960,ki=50);cast(p)
    wait(p,effect('luffy-dawn-cymbal'))
    battle(p,"b.enemy.x=1420")
    wait(p,"!b.p1ActionActive")
    h,maxh,_=hp(p);assert h==maxh
    # Facing left keeps mirrored sprite placement and damage.
    place(p,950,reverse=True,ki=50);cast(p)
    wait(p,effect('luffy-dawn-cymbal'))
    wait(p,"!b.p1ActionActive")
    h,maxh,_=hp(p);assert maxh-h==51
    assert not errors,errors
    print('Six specials passed at the intended Ki tiers, with single damage events. Dawn Cymbal can miss and mirrors correctly.')
    b.close()

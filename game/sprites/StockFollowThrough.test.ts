import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import sharp from 'sharp';
import { rebuildAlternatingGait } from './AlternatingGait';

const W=192,H=128;
async function atlas(folder:string,form:string) {
  const dir=new URL(`../assets/${folder}/`,import.meta.url);
  const data=JSON.parse(readFileSync(new URL(form+'.json',dir),'utf8'));
  const {data:pixels,info}=await sharp(readFileSync(new URL(data.meta.image,dir))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const get=(key:string)=>{
    const {frame:r,spriteSourceSize:t}=data.frames[key];
    const result=Buffer.alloc(W*H*4);
    for(let row=0;row<r.h;row++){
      const from=((row+r.y)*info.width+r.x)*4;
      pixels.copy(result,((row+t.y)*W+t.x)*4,from,from+4*r.w);
    }
    for(let j=0;j<result.length;j+=4) if(!result[j+3]) result.fill(0,j,j+4);
    return result;
  };
  return {data,get};
}

for(const form of ['saitama']){
  test(form+' preserves exact stock pixel anatomy, palette, footing and cast data',async()=>{
    const src=await atlas('fighter-motion',form);
    const cur=await atlas('fighter-motion-generated',form);
    assert.deepEqual(cur.data.motions.punch,src.data.motions.punch);
    const gait=rebuildAlternatingGait(form,Array.from({length:18},(_,i)=>src.get('walk-'+i)),W,H);
    assert.deepEqual(cur.data.contactGait,gait.cycle);
    let changed=0;
    for(let i=0;i<gait.cels.length;i++){
      const original=Buffer.from(gait.cels[i]);
      for(let j=0;j<original.length;j+=4) if(!original[j+3]) original.fill(0,j,j+4);
      const current=cur.get('stride-'+i);
      if(!original.equals(current)) changed++;
      assert.deepEqual(current.subarray(108*W*4),original.subarray(108*W*4),'soles '+i);
    }
    assert.ok(changed>=28,form+': shoulder timing visible across the stride');
    for(const action of ['punch','kick']){
      assert.deepEqual(cur.get(action+'-3'),src.get(action+'-3'),action+' impact');
      for(const i of [1,2,4]){
        const stock=src.get(action+'-'+i), after=cur.get(action+'-'+i);
        if(form==='saitama' && action==='punch' && i<4) assert.ok(after.equals(stock),'pressure launch unchanged');
        else assert.ok(!after.equals(stock),action+' transition '+i);
        assert.ok(after.subarray(109*W*4).equals(stock.subarray(109*W*4)),'support '+action+i);
        const colors=new Set<number>();
        for(let j=0;j<stock.length;j+=4) if(stock[j+3]>0) colors.add(stock.readUInt32LE(j));
        for(let j=0;j<after.length;j+=4) if(after[j+3]>0) assert.ok(colors.has(after.readUInt32LE(j)),'new blended color');
      }
    }
  });
}

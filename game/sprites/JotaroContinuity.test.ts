import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { maxTransformLevel } from '../utils/FighterRules';
import { prefersIntactWalk } from './IntactGait';
type Point=readonly[number,number];
type Frame={sourceSize:{w:number,h:number}; frame:{x:number,y:number,w:number,h:number}; spriteSourceSize:{x:number,y:number,w:number,h:number}};
type Atlas={frames:Record<string,Frame>;motions:{punch:Point;frames:Record<string,Point>};contactGait:{step:number;contacts:Point[]}};
const read=(form:string,generated=false):Atlas => JSON.parse(fs.readFileSync(new URL('../assets/fighter-motion'+(generated?'-generated':'')+'/'+form+'.json',import.meta.url),'utf8'));
test('Jotaro and Star Platinum use their intact native coats throughout a complete planted stride',()=>{
  assert.equal(maxTransformLevel({key:'jotaro'}),1);
  for(const form of ['jotaro','jotaro_ssj']) {
    const patch=read(form,true);
    assert.ok(prefersIntactWalk(form));
    const contacts=patch.contactGait.contacts;
    assert.equal(contacts.length,48);
    assert.ok(Math.max(...contacts.map(c=>c[1]))-Math.min(...contacts.map(c=>c[1]))<=2);
    const keys=Array.from({length:48},(_,i)=>patch.frames['stride-'+i]);
    for(const frame of keys)assert.deepEqual(frame.sourceSize,{w:192,h:128});
    assert.ok(new Set(keys.map(({frame})=>frame.x+','+frame.y)).size>=18);
  }
});
test('Jotaro retains his original punch socket through three visual-only ORA cels',()=>{
  const form='jotaro_ssj',stock=read(form),patch=read(form,true);
  assert.deepEqual(patch.motions.punch,stock.motions.punch);
  for(let i=0;i<3;i++) {
    const key='jotaro-ora-'+i;
    assert.ok(patch.frames[key]);
    assert.deepEqual(patch.frames[key].sourceSize,{w:192,h:128});
    assert.deepEqual(patch.motions.frames[key],stock.motions.punch);
    const r=patch.frames[key].spriteSourceSize;
    assert.ok(stock.motions.punch[0]>=r.x && stock.motions.punch[0]<r.x+r.w);
  }
  assert.equal(Object.keys(read('jotaro',true).frames).some(n=>n.startsWith('jotaro-ora-')),false);
});

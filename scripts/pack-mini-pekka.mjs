// Pack the reviewed Mini P.E.K.K.A. key cels into both Phaser art formats.
// Optional one-time extraction: pass the generated dual idle, base action
// sheet, and heroic action sheet. Otherwise reuse the checked-in key cels.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { measureFootContact, WALK_GROUND_Y } from '../game/sprites/WalkCycle.ts';

const W=192,H=128,keySize=104, atlasWidth=512;
const assets=new URL('../game/assets/',import.meta.url);
const art=new URL('../docs/art/mini-pekka/',import.meta.url);
await mkdir(art,{recursive:true});
const poses=[
  // name, visible height, center of weight and hand in the reviewed raw silhouette
  ['idle',44,.42,.53,.69], ['strideA',44,.43,.49,.63], ['pass',42,.40,.47,.65],
  ['strideB',44,.42,.49,.64], ['air',42,.47,.67,.65], ['windup',50,.58,.14,.38],
  ['slash',44,.43,.62,.56], ['guard',42,.46,.69,.66], ['land',41,.44,.47,.71],
];

async function cut(source, column, row, cols, rows) {
  const {width,height}=await sharp(source).metadata();
  const region={left:Math.floor(width*column/cols),top:Math.floor(height*row/rows),
    width:Math.floor(width*(column+1)/cols)-Math.floor(width*column/cols),
    height:Math.floor(height*(row+1)/rows)-Math.floor(height*row/rows)};
  const {data,info}=await sharp(source).extract(region).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let minX=info.width,maxX=-1,minY=info.height,maxY=-1;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
    const i=(y*info.width+x)*4;
    if(data[i+3]<128){data.fill(0,i,i+4);continue}
    data[i+3]=255;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  if(maxX-minX<32||maxY-minY<32)throw new Error('Missing authored pose '+column+','+row);
  return sharp(data,{raw:{width:info.width,height:info.height,channels:4}})
    .extract({left:minX,top:minY,width:maxX-minX+1,height:maxY-minY+1})
    .resize({width:keySize,height:keySize,fit:'inside',kernel:'nearest'}).png().toBuffer();
}
const artNames=['base','hero'];
if(process.argv.length===5) {
  for(let form=0;form<2;form++){
    // Individual transparent sprites, fixed cells with a one-pixel margin.
    const input=[await cut(process.argv[2],form,0,2,1)];
    for(let i=0;i<8;i++)input.push(await cut(process.argv[3+form],i%4,Math.floor(i/4),4,2));
    const layers=await Promise.all(input.map(async (buf,i)=>({input:buf,left:i%3*(keySize+2)+1,top:Math.floor(i/3)*(keySize+2)+1})));
    await sharp({create:{width:3*(keySize+2),height:3*(keySize+2),channels:4,background:'#00000000'}})
      .composite(layers).png().toFile(new URL(artNames[form]+'-keys.png',art).pathname);
  }
}

async function croppedCell(data, width, height) {
  let left=width,right=-1,top=height,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>0){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left||bottom<top) throw new Error('Empty key cel');
  return sharp(data,{raw:{width,height,channels:4}}).extract({left,top,width:right-left+1,height:bottom-top+1}).png().toBuffer();
}
const poseTrack = (name,dx=0,height=0,lean=0)=>({name,dx,height,lean});
const P=poseTrack;
const walk=[P('strideA',1),P('strideA',0,0,1),P('strideA',-1,-1,1),P('pass',1,0,-1),P('pass',0,1,-1),P('pass',-1,0),
 P('strideB',1,0,1),P('strideB',2,0,1),P('strideB',1,-1),P('strideB',0),P('strideB',-1,0,-1),P('strideB',-2,-1,-1),
 P('pass',1,0,1),P('pass',0,1),P('pass',-1),P('strideA',-2),P('strideA',-1,0,1),P('strideA',0,-1,1)];
const punch=[P('idle'),P('guard',-1),P('windup',-1),P('slash',3,0,2),P('slash',1,-1,1),P('idle')];
const kick=[P('idle'),P('land',-1),P('strideA',1),P('slash',3,0,2),P('strideB',0,-1),P('idle')];
const charge=[P('idle'),P('guard',-1),P('guard',0,-1),P('guard',0,0,1),P('guard',0,1),P('guard',0,-1,-1)];
const special=[P('idle'),P('guard',-1),P('windup',-1),P('slash',2,0,2),P('slash',1,0,1),P('idle')];
const combo=[
 [P('guard',-1),P('guard',0),P('slash',2,0,2),P('slash',1,-1),P('guard')],
 [P('land',-1),P('windup',-1,-1,1),P('slash',3,0,3),P('strideB',0,-1),P('idle')],
 [P('guard'),P('windup',-2),P('slash',4,0,3),P('slash',2,-1,1),P('land')],
];
const sets={walk,punch,kick,charge,special,
  defend:[P('idle'),P('guard'),P('guard',0,-1),P('guard')],
  jump:[P('land'),P('air',0,-1),P('air'),P('air',0,-1,-1)],
  fall:[P('air',0,0,-1),P('air'),P('land')],
  land:[P('land',0,-1),P('land'),P('idle')],
  'combo-1':combo[0], 'combo-2':combo[1], 'combo-3':combo[2],
};
// The combo contract starts at cel 1; all other tracks start at cel 0.
for(let form=0;form<2;form++){
  const key=form?'minipekka_ssj':'minipekka';
  const keySheet=await readFile(new URL(artNames[form]+'-keys.png',art));
  const sources=new Map();
  for(let i=0;i<poses.length;i++){
    const {data,info}=await sharp(keySheet).extract({left:i%3*(keySize+2),top:Math.floor(i/3)*(keySize+2),width:keySize+2,height:keySize+2})
      .ensureAlpha().raw().toBuffer({resolveWithObject:true});
    sources.set(poses[i][0],await croppedCell(data,info.width,info.height));
  }
  async function cel(pose) {
    const [name,h,center,gripX,gripY]=poses.find(x=>x[0]===pose.name);
    const buffer=sources.get(name);
    const {data,info}=await sharp(buffer).resize({height:h+pose.height,kernel:'nearest'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const left=96+pose.dx-Math.round(info.width*center), top=WALK_GROUND_Y+1-info.height;
    const art=Buffer.alloc(W*H*4);
    for(let y=0;y<info.height;y++){
      const shift=Math.round((1-y/(info.height-1))*pose.lean);
      data.copy(art,((top+y)*W+left+shift)*4,y*info.width*4,(y+1)*info.width*4);
    }
    return {art,hand:[left+Math.round(gripX*info.width+(1-gripY)*pose.lean),top+Math.round(gripY*info.height)]};
  }
  const entries={};const coords={};const walkPoints=[];
  for(const [action,track] of Object.entries(sets)) for(const [i,pose] of track.entries()){
    const name=action+'-'+(i+(action.startsWith('combo-')?1:0));
    const {art,hand}=await cel(pose);entries[name]=art;coords[name]=hand;
    if(action==='walk')walkPoints.push(measureFootContact(art,W,H));
  }
  const frames={},layers=[];
  let u=0,v=0,rowH=0;
  for(const [name,pixels] of Object.entries(entries)){
    let x0=W,y0=H,x1=-1,y1=-1;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++) if(pixels[(y*W+x)*4+3]){
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    const w=x1-x0+1,h=y1-y0+1;
    if(u+w>atlasWidth){u=0;v+=rowH+1;rowH=0}
    layers.push({input:await sharp(pixels,{raw:{width:W,height:H,channels:4}}).extract({left:x0,top:y0,width:w,height:h}).png().toBuffer(),left:u,top:v});
    frames[name]={frame:{x:u,y:v,w,h},rotated:false,trimmed:true,spriteSourceSize:{x:x0,y:y0,w,h},sourceSize:{w:W,h:H}};
    u+=w+1;rowH=Math.max(rowH,h);
  }
  const filename=key+'.png';
  await sharp({create:{width:atlasWidth,height:v+rowH,channels:4,background:'#00000000'}}).composite(layers)
    .png().toFile(new URL('fighter-motion/'+filename,assets).pathname);
  await writeFile(new URL('fighter-motion/'+key+'.json',assets),JSON.stringify({
    frames,meta:{image:filename},motions:{punch:coords['punch-3'],windup:coords['special-2'],special:coords['special-3'],frames:coords},walk:walkPoints,
  }));
  const roster=[P('idle'),P('idle',0,-1),P('idle'),P('idle',0,-1),walk[0],walk[4],walk[9],walk[13],punch[3],kick[3],P('guard'),charge[3]];
  const sheet=await Promise.all(roster.map(async (p,i)=>{
    const {art}=await cel(p);
    return {input:await sharp(art,{raw:{width:W,height:H,channels:4}}).png().toBuffer(),left:i*W,top:0};
  }));
  await sharp({create:{width:W*12,height:H,channels:4,background:'#00000000'}})
    .composite(sheet).png().toFile(new URL('roster/'+key+'-v1.png',assets).pathname);
  console.log(key,Object.keys(frames).length,'cels, 12 roster previews,',walkPoints.length,'sole contacts',coords['special-2'],coords['special-3']);
}

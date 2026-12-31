export const ARENA_WIDTH = 2000;
export const ARENA_WALL_LEFT = 50;
export const ARENA_WALL_RIGHT = ARENA_WIDTH - 50;
export const ARENA_FIGHTER_GAP = 40;

const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

/** Ordinary grounded movement respects the side it started on; jumps may cross. */
export function placeArenaStep(previousX:number,desiredX:number,rivalX:number,verticalGap:number):number{
  const desired=clamp(desiredX,ARENA_WALL_LEFT,ARENA_WALL_RIGHT);
  if(Math.abs(verticalGap)>105)return desired;
  const rival=clamp(rivalX,ARENA_WALL_LEFT,ARENA_WALL_RIGHT);
  const wasLeft=previousX<=rival;
  const separated=wasLeft?Math.min(desired,rival-ARENA_FIGHTER_GAP):Math.max(desired,rival+ARENA_FIGHTER_GAP);
  return clamp(separated,ARENA_WALL_LEFT,ARENA_WALL_RIGHT);
}

export type ArenaView={x:number;y:number;zoom:number};
export type FighterEnvelope={left:number;right:number;top:number;bottom:number};
export type SpiritBombEnvelope=FighterEnvelope & { rise:number };

export function fitArenaView(a:FighterEnvelope,b:FighterEnvelope,floor:number,width:number,height:number,
  current:ArenaView,delta:number,touchHud=false,spirit?:SpiritBombEnvelope,aerialFocus=false):ArenaView {
  const left=Math.min(a.left,b.left,spirit?.left??Infinity);
  const right=Math.max(a.right,b.right,spirit?.right??-Infinity);
  const top=Math.min(a.top,b.top,spirit?.top??Infinity);
  const bottom=Math.max(a.bottom,b.bottom,floor+18,spirit?.bottom??-Infinity);
  const xRoom=Math.max(1,width/2-36);
  const topPad=aerialFocus ? Math.min(122,Math.round(height*0.225)) : (touchHud||spirit?72:28);
  const headRoom=Math.max(1,height/2-topPad);
  const footRoom=Math.max(1,height/2-28);
  const yRoom=headRoom+footRoom;
  // Make room for the impending lift while the palms are still low.
  // Only the real envelope constrains the current frame.
  const anticipatedTop=spirit ? Math.min(top,spirit.top-spirit.rise) : top;
  const softZoom=Math.min(1,(2*xRoom)/Math.max(1,right-left+56),yRoom/Math.max(1,bottom-anticipatedTop+6));
  const hardZoom=Math.min(1,(2*xRoom)/Math.max(1,right-left),yRoom/Math.max(1,bottom-top));
  // Smooth within safe limits, but never catch up after a fighter already left the view.
  const t=1-Math.exp(-Math.max(0,delta)/(spirit?.rise ? 48 : 145));
  const zoom=Math.min(current.zoom+(softZoom-current.zoom)*t,hardZoom);
  const mid=(left+right)/2;
  const x=clamp(current.x+(mid-current.x)*t,right-xRoom/zoom,left+xRoom/zoom);
  const groundTarget=floor-footRoom*.81/zoom;
  const targetY=(spirit?.rise||aerialFocus) ? Math.min(groundTarget,anticipatedTop+headRoom/zoom) : groundTarget;
  const y=clamp(current.y+(targetY-current.y)*t,bottom-footRoom/zoom,top+headRoom/zoom);
  return {x,y,zoom};
}

/** Fit the painted stage behind the combat plane while keeping its ground registered. */
export function arenaBackdrop(view:ArenaView,screenW:number,screenH:number,floor:number,
  walkBand:number,panX:number,panY:number) {
  const ratio=16/9;
  const halfW=screenW/(2*view.zoom),halfH=screenH/(2*view.zoom);
  const scrollX=view.x-screenW/2,scrollY=view.y-screenH/2;
  const centerX=screenW/2+scrollX*panX;
  const centerY=screenH/2+scrollY*panY;
  const visibleGround=floor-scrollY*(1-panY);
  const height=Math.max(1238,(2*halfW+112)/ratio,(visibleGround-(centerY-halfH)+56)/walkBand,
    ((centerY+halfH)-visibleGround+56)/(1-walkBand));
  const width=height*ratio;
  const x=clamp(480,centerX+halfW+28-width/2,centerX-halfW-28+width/2);
  const y=visibleGround-(walkBand-.5)*height;
  return {x,y,width,height};
}

export function arenaSurface(id:string): {color:number;kind:"dust"|"ice"|"ember"|"spark";walkBand:number} {
  switch(id) {
    case "arena_ice":return {color:0xbdedf9,kind:"ice",walkBand:.755};
    case "arena_lava":return {color:0xffa255,kind:"ember",walkBand:.75};
    case "arena_desert":return {color:0xdca875,kind:"dust",walkBand:.74};
    case "arena_tournament":return {color:0xf0dab0,kind:"dust",walkBand:.76};
    case "arena_city":return {color:0xc4b9a7,kind:"dust",walkBand:.765};
    case "arena_dark":return {color:0xabb2ff,kind:"spark",walkBand:.755};
    case "arena_namek":return {color:0x9be0bd,kind:"dust",walkBand:.75};
    default:return {color:0xd7bd8e,kind:"dust",walkBand:.75};
  }
}

/** Presentation only: a heavy landing never changes speed, damage or collision. */
export function arenaLandingWeight(key:string,level:number):number {
  if(key==="minipekka")return .65;
  if(key==="optimus" || (level>0&&(key==="madara"||key==="itachi")))return 1.45;
  return 1;
}

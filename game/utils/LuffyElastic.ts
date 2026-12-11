export type LuffyForm = 0 | 1 | 2;
export const LUFFY_FORMS = ["Base", "Gear 2", "Gear 5"] as const;
export const luffyForm = (level: number): LuffyForm => level === 2 ? 2 : level === 1 ? 1 : 0;
export const luffyWalkMultiplier = (key: string, level: number) => key === "luffy" && level === 1 ? 1.14 : 1;

export const LUFFY_MOVES = {
  jab: { names: ["Pistola", "Pistola a Jato", "Pistola Elástica"], reach: [150,174,179], damage: [12,12,12], heads: 1 },
  special: { names: ["Pistola de Borracha", "Pistola a Jato", "Dawn Cymbal"], reach: [372,415,388], damage: [32,31,34], heads: 1 },
  super: { names: ["Metralhadora de Borracha", "Jet Bazooka", "Punho Bajrang"], reach: [425,450,485], damage: [57,55,55], heads: 5 },
} as const;

/** A moving fist sweeps its previous-to-current segment. Large frame steps
 * cannot skip a target; the test is mirrored identically for P1 and P2. */
export function elasticFistHits(
  targetX: number, targetY: number, oldX: number, oldY: number,
  x: number, y: number, radius: number,
) {
  const dx = x - oldX, dy = y - oldY;
  const t = Math.max(0, Math.min(1,
    ((targetX - oldX) * dx + (targetY - oldY) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(targetX - (oldX + dx * t), targetY - (oldY + dy * t)) <= radius;
}

export type ElasticPoint = {x:number;y:number};

/** Sample a curved limb with no hard elbow between stretched sprite sections. */
export function elasticArmPoints(from:ElasticPoint, to:ElasticPoint, lift:number, sections:number) {
  const cx=from.x+(to.x-from.x)*.46;
  const cy=(from.y+to.y)*.5-lift*2;
  return Array.from({length:sections+1},(_,index)=>{
    const t=index/sections, n=1-t;
    return {x:n*n*from.x+2*n*t*cx+t*t*to.x, y:n*n*from.y+2*n*t*cy+t*t*to.y};
  });
}

/** Locate the drawn wrist after the sprite's mirroring and rotation. */
export function elasticArtSocket(x:number,y:number,w:number,h:number,
  u:number,v:number,flip:boolean,angle:number):ElasticPoint {
  const dx=(flip?.5-u:u-.5)*w, dy=(v-.5)*h;
  return {x:x+Math.cos(angle)*dx-Math.sin(angle)*dy,y:y+Math.sin(angle)*dx+Math.cos(angle)*dy};
}

export const LUFFY_BARRAGE_BODY_GAP = 27;

/** Route the six visible strokes toward the near face of an opponent in the
 * attack corridor. The forearm itself stays on its horizontal release line. */
export function luffyBarrageStroke(
  hand:ElasticPoint, target:ElasticPoint, facing:1|-1,
  rest:number, reach:number, progress:number, out:boolean, priorLimit?:number,
) {
  const approach=(target.x-hand.x)*facing;
  const aligned=approach>0 && Math.abs(target.y-hand.y)<=54;
  const cap=aligned?Math.max(0,approach-LUFFY_BARRAGE_BODY_GAP-rest):undefined;
  const amount=reach*progress;
  const contactLimit=priorLimit ?? (out && cap!==undefined && amount>=cap ? cap : undefined);
  const extension=Math.min(amount,cap??Infinity,
    contactLimit===undefined?Infinity:out?contactLimit:contactLimit*progress);
  // The visible limb and the shoulder share actual forward travel, including
  // a punch shortened by contact. Never keep leaning into a stopped fist.
  const available=Math.min(reach,cap??Infinity,contactLimit??Infinity);
  const drive=available>0?extension/available:0;
  return {x:hand.x+facing*(rest+extension),y:hand.y,contactLimit,drive};
}

/** Upper-body lean on the drawn release cel. Bands leave the pelvis/feet
 * entirely in the original stationary sprite, with no warp at the waist. */
export const LUFFY_BARRAGE_BANDS = [[0,54,.32],[54,60,.46],[60,66,.63],[66,72,.81],
  [72,82,1],[82,88,.82],[88,94,.58],[94,100,.31],[100,106,.08]] as const;
export const LUFFY_BARRAGE_LOWER = "elastic-barrage-lower";
export const LUFFY_BARRAGE_REAR_BANDS = [[0,54,.32],[54,60,.46],[60,66,.63],[66,72,.81],
  [72,79,1],[79,88,.82],[88,94,.58],[94,100,.31],[100,106,.08]] as const;
export const luffyBarrageBand = (i:number,rear=false)=>"elastic-barrage-"+(rear?"rear-":"")+"body-"+i;
export const luffyBarrageArm = (i:number) => i % 2 === 0 ? "left" : "right";
export function luffyBarrageShoulder(progress:number) {
  const p=Math.max(0,Math.min(1,progress));
  return -2.5+11*p;
}

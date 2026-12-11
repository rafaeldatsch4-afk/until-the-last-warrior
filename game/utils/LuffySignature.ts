export type LuffySignature = "bazooka" | "cymbal";
export const LUFFY_PALMS = "luffy-signature-palms";
export const LUFFY_SIGNATURE_POSES = {bazooka:"luffy_ssj_bazooka_pose",cymbal:"luffy_ui_cymbal_pose"} as const;
export const LUFFY_CYMBAL_CLOSE_MS = 364;
export const LUFFY_CYMBAL_REACH = 360;
export const LUFFY_JET_BAZOOKA_REACH = 425;

export function luffySignature(level:number, isSuper:boolean):LuffySignature|undefined {
  if (level === 1 && isSuper) return "bazooka";
  if (level === 2 && !isSuper) return "cymbal";
}
export const signatureCastKey = (move:LuffySignature, phase:"windup"|"release"|"recovery") =>
  `luffy_${move}_cast${phase}`;

export function lockCymbalPoint(origin:number,target:number,direction:1|-1) {
  const distance=Math.max(76,Math.min(LUFFY_CYMBAL_REACH,(target-origin)*direction));
  return Math.min(1955,Math.max(45,origin+direction*distance));
}
export function cymbalContact(centerX:number,centerY:number,bodyX:number,bodyY:number,
  attackerX:number, facing:1|-1) {
  return (bodyX-attackerX)*facing>0 && Math.abs(centerX-bodyX)<=70 && Math.abs(centerY-bodyY)<=75;
}

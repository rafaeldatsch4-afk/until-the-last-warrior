export const LUFFY_GEAR2_POSES = "luffy-gear2-poses";
export const LUFFY_GEAR2_ANIMATION = "luffy_transform";
export const LUFFY_GEAR2_CONTACT_FRAME = 3; // First painted cel with palm on the ground.
export const LUFFY_GEAR2_POSE_MS = [140, 210, 230, 310, 330, 240, 245, 235] as const;
export const LUFFY_GEAR2_RECOVERY_MS = 500;
export const luffyGear2StartsGrounded = (fighter:string, level:number) => fighter === "luffy" && level === 0;

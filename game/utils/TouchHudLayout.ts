import { buttonsOverlap, containsButton, clampButton, compactActionGrid } from "./MobileButtonInput";
import type { ButtonBounds, ButtonCircle, ButtonPoint } from "./MobileButtonInput";

export const HUD_KEYS = ["JOYSTICK", "ATK", "KI", "DEF", "DSH", "CHG", "SPC", "TRN"] as const;
export type HudKey = typeof HUD_KEYS[number];
export type HudLayout = Record<HudKey, ButtonCircle>;
export type HudPositions = Partial<Record<HudKey, ButtonPoint>>;
export interface TouchHudConfig {
  dpadPos?: ButtonPoint;
  dpadScale?: number;
  buttonsPos?: ButtonPoint;
  buttonsScale?: number;
  opacity?: number;
  /** 0–1 within the playable area, accounting for the radius of each control. */
  positions?: HudPositions;
}
export const HUD_COLORS: Record<HudKey, number> = {
  JOYSTICK:0x3498db, ATK:0xe74c3c, KI:0x00ffff, DEF:0x3498db, DSH:0xff9900,
  CHG:0x2ecc71, SPC:0xf1c40f, TRN:0x9b59b6,
};
export const TOUCH_HUD_CHANGED = "touch-hud-changed";
const cl = (v:number,a:number,b:number) => Math.min(b,Math.max(a,v));
const validPoint = (value?:ButtonPoint) => !!value && Number.isFinite(value.x) && Number.isFinite(value.y);
export const joystickScale = (cfg?:TouchHudConfig) => cl(Number.isFinite(cfg?.dpadScale) ? cfg!.dpadScale! : 1,.85,1.35);
export const touchHudBounds = (safe:ButtonBounds) => ({...safe,top:safe.top+72});
export function normalizeHudPoint(p:ButtonPoint, r:number, b:ButtonBounds):ButtonPoint {
  return {
    x:cl((p.x-b.left-r)/Math.max(1,b.right-b.left-2*r),0,1),
    y:cl((p.y-b.top-r)/Math.max(1,b.bottom-b.top-2*r),0,1),
  };
}
export function restoreHudPoint(p:ButtonPoint, r:number, b:ButtonBounds):ButtonPoint {
  return clampButton({
    x:b.left+r+cl(p.x,0,1)*(b.right-b.left-2*r),
    y:b.top+r+cl(p.y,0,1)*(b.bottom-b.top-2*r),
  },r,b);
}

/** The editor and the battle share their default centers, radii and placement constraints. */
export function resolveTouchHud(safe:ButtonBounds, cfg?:TouchHudConfig, legacy:HudPositions = {}):HudLayout {
  const b=touchHudBounds(safe);
  const js=joystickScale(cfg), r=46*js;
  const g=compactActionGrid(b,cfg?.positions ? undefined : cfg?.buttonsPos,cfg?.buttonsScale);
  const oldJoy=cfg?.dpadPos;
  const joy=(validPoint(oldJoy) && (oldJoy!.x!==150 || oldJoy!.y!==380) && !cfg?.positions)
    ? oldJoy! : {x:b.left+r+18,y:b.bottom-r-8};
  const t=Math.round(26*js);
  const defaults:HudLayout={
    JOYSTICK:{...joy,radius:r},
    ATK:{x:g.x,y:g.y,radius:g.primary},
    KI:{x:g.x-g.column,y:g.y-g.row,radius:g.secondary},
    DEF:{x:g.x-2*g.column,y:g.y,radius:g.secondary},
    DSH:{x:g.x-2*g.column,y:g.y-g.row,radius:g.secondary},
    CHG:{x:g.x-g.column,y:g.y,radius:g.secondary},
    SPC:{x:g.x,y:g.y-g.row,radius:g.secondary},
    TRN:{x:joy.x,y:joy.y-r-t-14,radius:t},
  };
  const out={} as HudLayout;
  const free=(p:ButtonCircle)=>!Object.values(out).some(q=>buttonsOverlap(p,q));
  // Commit custom centers before any fallbacks, so an unused default position
  // cannot silently displace a custom button (including swaps).
  for (const k of HUD_KEYS) {
    const p=cfg?.positions ? cfg.positions[k] : legacy[k];
    if (!validPoint(p)) continue;
    const radius=defaults[k].radius;
    const point=cfg?.positions ? restoreHudPoint(p!,radius,b) : p!;
    const candidate={...point,radius};
    if ((cfg?.positions || containsButton(b,candidate)) && free(candidate)) out[k]=candidate;
  }
  for (const k of HUD_KEYS) {
    if (out[k]) continue;
    const p=clampButton(defaults[k],defaults[k].radius,b);
    if (free(p)) { out[k]=p; continue; }
    let best=p, distance=Infinity;
    for(let y=b.top+p.radius;y<=b.bottom-p.radius;y+=8) {
      for(let x=b.left+p.radius;x<=b.right-p.radius;x+=8) {
        const d=(x-p.x)**2+(y-p.y)**2;
        const trial={x,y,radius:p.radius};
        if(d<distance && free(trial)) { best=trial;distance=d; }
      }
    }
    out[k]=best;
  }
  return out;
}

export function loadLegacyTouchHud(storage:Pick<Storage,"getItem">): HudPositions {
  const out:HudPositions={};
  for (const k of HUD_KEYS) {
    try {
      const p=JSON.parse(storage.getItem("hudPos_"+k) ?? "null");
      if (validPoint(p)) out[k]=p;
    } catch { /* An older save can contain malformed entries. */ }
  }
  return out;
}

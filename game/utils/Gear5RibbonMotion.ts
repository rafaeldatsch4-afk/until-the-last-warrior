import { LUFFY_SIGNATURE_POSES } from "./LuffySignature";
const TAU = 2 * Math.PI;
const clamp = (n:number, lo:number, hi:number) => Math.max(lo,Math.min(n,hi));
export const GEAR5_RIBBON_REVEAL_MS = 540;
export const GEAR5_RIBBON_FRAMES = 8;

export type Gear5RibbonState = { time:number; pace:number; lag:number };
export const freshGear5Ribbon = ():Gear5RibbonState => ({time:0,pace:0,lag:0});
export function isGear5RibbonForm(textureKey:string) {
  return textureKey === "fighter-motion:luffy_ui" || textureKey === "luffy_ui" || textureKey === "luffy_ui_shoulders" || textureKey === LUFFY_SIGNATURE_POSES.cymbal;
}

export function stepGear5Ribbon(state:Gear5RibbonState, deltaMs:number, dx:number, facing:1|-1, walking:boolean) {
  const delta = clamp(deltaMs,0,50);
  const velocity = delta > 0 && Math.abs(dx) < 32 ? clamp(dx / delta,-1,1) : 0;
  const mix = 1-Math.exp(-delta/95);
  const pace = state.pace+(Math.abs(velocity)-state.pace)*mix;
  const lag = state.lag+(-velocity*24-state.lag)*mix;
  const time = state.time+delta;
  // Movement adds a quicker flap. Rest never resets phase or freezes the ribbon.
  const phase = time/920 + (walking ? Math.min(pace,.8)*.12*Math.sin(time/145) : 0);
  const wave = Math.sin(phase*TAU);
  const bloom = clamp(time/GEAR5_RIBBON_REVEAL_MS,0,1);
  const open = 1-(1-bloom)**3;
  return { time,pace,lag,
    cel: Math.floor(phase*GEAR5_RIBBON_FRAMES) % GEAR5_RIBBON_FRAMES,
    x: -facing*(6+3*pace)+lag,
    y: -3-wave*(2.2+pace*4.3),
    angle: wave*(1.8+pace*4.6)*facing+lag*.19,
    width: .66+.34*open+pace*.1,
    height: .76+.24*open+wave*.045,
    alpha: .86*open,
  };
}

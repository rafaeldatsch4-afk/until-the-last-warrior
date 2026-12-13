import type Phaser from "phaser";
import { kiChargeProfile } from "../sprites/KiChargeProfiles";

type Ink = {
  gfx: Phaser.GameObjects.Graphics;
  power: number;
  last: number;
  since: number;
  releaseAt?: number;
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const fract = (x: number) => x - Math.floor(x);
const anchorOffset = {
  hands: [19, 52], forward: [43, 42], core: [3, 50],
  staff: [51, 18], blade: [58, 68], feet: [0, 103],
} as const;

export function isKiChargeAnimation(key: string) {
  return key.endsWith("_charge") || key.endsWith("_chargestart");
}

/** Two reusable Graphics objects for the match, never a full body disc or a per-frame particle allocation. */
export class KiChargeEffects {
  private states: (Ink | undefined)[] = [];
  constructor(private readonly scene: Pick<Phaser.Scene, "add">) {}

  update(index: 0 | 1, sprite: Phaser.GameObjects.Sprite, form: string, now: number,
    holding: boolean, lowEffects: boolean, customColor?: number) {
    let state = this.states[index];
    if (!sprite?.active || !sprite.visible) {
      if (state) { state.gfx.clear().setVisible(false); state.power = 0; state.last = -Infinity; }
      return;
    }
    if (!state) {
      if (!holding) return;
      state = this.states[index] = {
        gfx: this.scene.add.graphics().setDepth(2), power: .22, last: now - 36, since: now,
      };
    }
    if (!holding && !state.power) return;
    const step = now - state.last;
    if (step < (lowEffects ? 45 : 26)) return;
    if (holding) {
      if (!state.power || state.releaseAt !== undefined) state.since = now;
      state.releaseAt = undefined;
    } else if (state.releaseAt === undefined) {
      state.releaseAt = now;
    }
    const elapsed = Math.min(105, step);
    state.power = clamp01(state.power + elapsed * (holding ? 1/138 : -1/150));
    state.last = now;
    const { gfx } = state;
    gfx.clear().setVisible(state.power > 0);
    if (!state.power) return;
    const kit = kiChargeProfile(form);
    const color = customColor ?? kit.primary, light = kit.highlight;
    const a = state.power;
    const phase = (now - state.since) * .001 * kit.speed;
    const [ox, oy] = anchorOffset[kit.anchor];
    const z = Math.max(.55, Math.min(1.55, Math.abs(sprite.scaleX) / 3));
    const flip = sprite.flipX ? -1 : 1;
    const cx = sprite.x + flip * ox * z, cy = sprite.y + oy * z;
    const ground = sprite.y + 124 * z;
    const spread = kit.reach * z;
    const stroke = (x1: number, y1: number, x2: number, y2: number, width: number, c: number, alpha: number) => {
      gfx.lineStyle(Math.max(1,width*z), c, clamp01(alpha*a)).lineBetween(x1,y1,x2,y2);
    };
    const diamond = (x: number, y: number, size: number, c: number, alpha: number) => {
      gfx.fillStyle(c, clamp01(alpha*a)).fillTriangle(x-size,y,x,y-size,x+size,y)
        .fillTriangle(x-size,y,x,y+size,x+size,y);
    };
    const count = lowEffects ? 4 : 8;

    if (kit.style === "thrusters") {
      // Sprite coordinates for the bottom edge of each gauntlet and each heel.
      // The same atlas units mirror with flipX as the fighter turns.
      const cel = Number(/-(\d+)$/.exec(String(sprite.frame.name))?.[1] ?? 0);
      const rear = cel === 1 || cel === 4 ? [81, 91] : [81, 95];
      const front = cel === 1 || cel === 4 ? [117, 91] : [122, 95];
      const points = form === "optimus_ssj"
        ? [[83, 66,-.19,-1],[107,67,.14,-1]]
        : [[rear[0],rear[1],-.66,.82],[front[0],front[1],.85,.51],[83,120,-.24,1],[108,121,.24,1]];
      for (let i=0;i<points.length;i++) {
        const [px,py,dx,dy] = points[i];
        const x = sprite.x + (px-96)*z*3*flip, y = sprite.y + (py-64)*z*3;
        const jet = (i < 2 ? 49 : 40) * z * (.73+.27*Math.sin(phase*19+i*3)**2);
        const tipX = x + dx*jet*flip, tipY = y + dy*jet;
        const nx = -dy*8*z*flip, ny = dx*8*z;
        const furthestX=tipX+dx*10*z*flip, furthestY=tipY+dy*10*z;
        gfx.fillStyle(color,.27*a).fillTriangle(x+nx*1.13,y+ny*1.13,x-nx*1.13,y-ny*1.13,furthestX,furthestY);
        gfx.fillStyle(color,.85*a).fillTriangle(x+nx,y+ny,x-nx,y-ny,tipX,tipY);
        gfx.fillStyle(0x77d9ff,.96*a).fillTriangle(x+nx*.63,y+ny*.63,x-nx*.62,y-ny*.62,x+(tipX-x)*.75,y+(tipY-y)*.75);
        gfx.fillStyle(light,.99*a).fillTriangle(x+nx*.39,y+ny*.39,x-nx*.39,y-ny*.39,(tipX+x)/2,(tipY+y)/2);
        stroke(x+nx,y+ny,x-nx,y-ny,2.5,light,.91);
        if (!lowEffects) {
          const q = fract(phase*7+i*.21);
          diamond(tipX+dx*11*q*flip,tipY+dy*11*q,2.2*z,light,(1-q)*.78);
        }
      }
      return;
    }

    if (kit.style === "gravity") {
      // Loose stones rise off the same ground line as the planted soles,
      // hang with separate weights, and fall back as the aura fades.
      const since = (state.releaseAt ?? now) - state.since;
      const falling = state.releaseAt === undefined ? 0 : clamp01((now-state.releaseAt)/145)**1.6;
      for (let i=0;i<(lowEffects?3:6);i++) {
        const lift = clamp01((since-55-i*35)/(420+i*35));
        const up = lift*lift*(3-2*lift)*(1-falling);
        const side = i%2 ? -1 : 1;
        const rx = sprite.x + side*(42+i*9+Math.sin(phase*4+i)*8*up)*spread;
        const ry = sprite.y + 166*z - up*(55+i*15)*spread;
        const t = (5+i%4*1.8)*z;
        const spin = phase*(i%2 ? -1.5 : 1.1);
        const x1=Math.cos(spin)*t, y1=Math.sin(spin)*t;
        const x2=-y1*.7, y2=x1*.7;
        gfx.fillStyle(0x9d879f,.94*a).fillTriangle(rx+x1,ry+y1,rx+x2,ry+y2,rx-x1,ry-y1);
        gfx.fillStyle(0x5d4c68,.98*a).fillTriangle(rx+x1,ry+y1,rx-x2,ry-y2,rx-x1,ry-y1);
        stroke(rx+x1,ry+y1,rx+x2,ry+y2,1.6,light,.91);
        stroke(rx+x2,ry+y2,rx-x1,ry-y1,1.2,color,.93);
        stroke(rx-x1,ry-y1,rx-x2,ry-y2,1.1,light,.64);
      }
      for(let i=0;i<count+2;i++) {
        const u=fract(phase*(1.23+i%3*.29)+i*.61803), side=i%2?-1:1;
        const x=sprite.x+side*(30+i%5*11+Math.sin(u*8+i)*9)*spread, y=ground+21*z-u*172*spread;
        const tip=x+side*(14-9*u)*spread, height=(22+Math.sin(i+u*5)*7)*spread;
        const blink=Math.sin(u*Math.PI);
        stroke(x,y,x+side*8*spread,y-height*.55,6,color,blink*.78);
        stroke(x+side*8*spread,y-height*.55,tip,y-height,3,i%3?color:light,blink*.99);
      }
      return;
    }

    if (kit.style === "storm") {
      const bolt = (x: number,y: number,side: number,length: number,seed:number,alpha:number) => {
        let px=x, py=y;
        for (let j=1;j<=4;j++) {
          const nx=x+side*(j*length*.19+(j%2?8:-5))*spread;
          const ny=y-j*(length*.18+Math.sin(seed+j*2)*7)*spread;
          stroke(px,py,nx,ny,5,color,alpha*.83);
          stroke(px,py,nx,ny,1.8,light,alpha);
          if (j===2) {
            const bx=nx+side*16*spread,by=ny+11*spread;
            stroke(nx,ny,bx,by,3,color,alpha*.72);
            stroke(nx,ny,bx,by,1.3,light,alpha*.86);
          }
          px=nx;py=ny;
        }
      };
      const salt = Math.floor(phase * 15);
      for(let i=0;i<(lowEffects?4:6);i++) {
        const side=i%2?-1:1, lane=Math.floor(i/2), wave=fract(Math.sin(salt*127.1+i*311.7)*43758.54);
        bolt(sprite.x+side*(29+lane*10)*spread,
          ground-(8+lane*35+wave*14)*spread,side,47+18*wave,salt+i,.55+.38*wave);
      }
      return;
    }

    if (kit.style === "flare") {
      // Goku's existing flame palette grows out of his planted stance. On
      // release the tips break away as embers while the flame roots go dark.
      const release = state.releaseAt === undefined ? 0 : clamp01((now - state.releaseAt) / 150);
      const extent = .28 + .72 * a;
      const sole = sprite.y + (sprite.height - sprite.displayOriginY) * Math.abs(sprite.scaleY);
      for (let i = 0; i < count; i++) {
        const side = i % 2 ? -1 : 1;
        const lane = Math.floor(i / 2);
        const beat = (1 + Math.sin(phase * 12 + lane * 1.4)) / 2;
        const x = sprite.x + side * (29 + lane * 9) * spread * (.7 + .3 * extent);
        const root = sole - lane * 5 * spread;
        const length = (130 + lane * 12 + beat * 23) * spread * extent;
        const bend = side * (6 + beat * 5) * spread;
        const tipY = root - length;
        const opacity = (1 - release) * (.48 + .33 * beat);
        stroke(x, root, x + bend, tipY + length * .36, 4, color, opacity);
        stroke(x + bend, tipY + length * .36, x + bend * .32, tipY, 2, light, opacity);
        if (i % 3 !== 0) {
          const drift = fract(phase * (1.9 + lane * .26) + i * .381966);
          diamond(x + bend * (.5 + drift), tipY - (drift * 18 + release * 38) * spread,
            (2.3 - drift) * z, light, (1 - drift) * .84);
        }
      }
      return;
    }

    for (let i = 0; i < count; i++) {
      const u = fract(phase * (1 + i % 3 * .19) + i * .381966);
      const blink = Math.sin(u * Math.PI);
      const s = i % 2 ? -1 : 1;
      const colorAt = i % 3 ? color : light;
      switch (kit.style) {
        case "jets": case "chakra": {
          const x = sprite.x + (s * (35 + i%4*10) + Math.sin(u*6+i)*(kit.style==="chakra"?14:7)) * spread;
          const y = ground - u * (kit.style==="jets"?178:133) * spread;
          const drift = kit.style==="jets"?8*s:4 * Math.sin(i);
          stroke(x,y,x+drift*spread,y- (14+u*16)*spread,kit.style==="chakra"?4:3,colorAt,blink*.91);
          if (i % 2 === 0) diamond(x,y,3*z,light,blink*.7);
          break;
        }
        case "pulse": case "cells": case "zen": {
          const x = cx + Math.cos(i*2.399+phase) * (12+(1-u)*52) * spread;
          const y = cy + Math.sin(i*2.399) * (7+(1-u)*43) * spread;
          const size = (kit.style==="cells"?3.6:2.4) * z * (.5+u);
          diamond(x,y,size,colorAt,blink*.92);
          if (kit.style==="pulse") stroke(x,y,x+(x-cx)*.13,y+(y-cy)*.13,2,colorAt,blink*.68);
          if (i===0&&kit.style!=="zen") diamond(cx,cy,(4+2*Math.sin(phase*8)**2)*z,light,.83);
          break;
        }
        case "edge": case "forge": case "circuit": {
          const x = cx + flip * ((u-.47)*67 + i%3*4) * spread;
          const y = cy + (u-.48) * (kit.style==="edge" ? s*42 : -35) * spread;
          stroke(x-9*spread,y+6*spread,x+10*spread,y-7*spread,2.5,colorAt,blink*.93);
          diamond(x,y,2.6*z,light,blink*.8);
          if (kit.style==="circuit" && i%2) stroke(x,y,x,y+14*spread,2,color,blink*.54);
          break;
        }
        case "runes": case "comedy": {
          const x = cx + Math.cos(phase*3+i*1.7) * (13 + i%3*5) * spread;
          const y = cy + (u - .5)*69*spread;
          const t = (kit.style==="comedy"?4:2.5)*z;
          diamond(x,y,t,colorAt,blink*.95);
          stroke(x-t*1.6,y,x+t*1.6,y,1.5,light,blink*.73);
          if (kit.style==="runes") stroke(x,y+t*1.7,x,y-t*1.7,1.25,color,blink*.7);
          break;
        }
        case "matrix": case "gadget": {
          const x = cx + s * (6 + i%4*(kit.style==="matrix"?8:5)) * spread;
          const y = cy - (10 + u * (kit.style==="matrix"?45:29)) * spread;
          const sz=(i%3+2)*z;
          gfx.fillStyle(colorAt,blink*a*.86).fillRect(x,y,sz,sz);
          if (i%2) stroke(x,y+sz*2,x+sz*(kit.style==="matrix"?3:2),y+sz*2,2,color,blink*.65);
          break;
        }
        case "voltage": {
          const x = cx + (i-3)*10*spread, y = cy + Math.sin(i*2+phase*19)*27*spread;
          const dir = (i%2?1:-1)*flip, rise = (i%3+1)*5*spread;
          stroke(x,y,x+dir*9*spread,y-rise,3,colorAt,blink*.94);
          stroke(x+dir*9*spread,y-rise,x+dir*2*spread,y-rise*1.7,2.5,colorAt,blink*.94);
          stroke(x+dir*2*spread,y-rise*1.7,x+dir*16*spread,y-rise*2.3,2,light,blink*.85);
          break;
        }
        case "cursed": case "embers": {
          const x = cx + (s*(11+i%4*8)+u*10*flip)*spread;
          const y = cy + 42*spread - u*(kit.anchor==="feet"?93:89)*spread;
          stroke(x,y,x+s*(kit.style==="cursed"?16:6)*spread,y-13*spread,2.5,colorAt,blink*.9);
          if (kit.style==="embers" && kit.anchor==="forward") {
            const w=(7+i%3*2)*z;
            gfx.fillStyle(0x22202b,blink*a*.82).fillTriangle(x-w,y+2*z,x+w,y-5*z,x-w*.55,y+7*z);
            stroke(x-w,y+2*z,x+w,y-5*z,1.25,light,blink*.67);
          } else if (i%3===0) diamond(x,y,3*z,light,blink*.64);
          break;
        }
        case "orbit": case "warp": {
          const t = phase*(kit.style==="orbit"?2.6:5.2) + i*.78;
          const x = cx + Math.cos(t)* (kit.style==="orbit"?33:45) * u * spread;
          const y = cy + Math.sin(t)* (kit.style==="orbit"?21:35) * u * spread;
          const r = (i%3+2)*z;
          diamond(x,y,r,colorAt,blink*.85);
          if (i%2===0) stroke(x,y,x-Math.sin(t)*11*spread,y+Math.cos(t)*11*spread,2,colorAt,blink*.79);
          break;
        }
        case "stand": case "breeze": {
          const x = cx + (s*(15+i%4*8)+u*12*flip)*spread;
          const y = cy - u*(kit.style==="stand"?90:25)*spread + (kit.style==="stand"?43:24)*z;
          stroke(x,y,x+s* (kit.style==="stand"?8:15)*spread,y- (kit.style==="stand"?18:4)*spread,2,colorAt,blink*.62);
          break;
        }
        case "web": {
          const x = cx + flip*(u*55-i%3*7)*spread, y = cy + s*(i%4)*6*spread - u*34*spread;
          stroke(x,y,x-flip*18*spread,y+7*spread,1.6,colorAt,blink*.77);
          if (i%2===0) stroke(x-3*spread,y-4*spread,x-2*spread,y+4*spread,1.5,light,blink*.63);
          break;
        }
      }
    }
  }

  clear() {
    for (const state of this.states) {
      if (state?.gfx.scene) state.gfx.clear().setVisible(false);
      if (state) { state.power = 0; state.last = -Infinity; }
    }
  }
}

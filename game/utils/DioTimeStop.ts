/** Match-local clock: pausing Training/Versus doesn't consume the window. */
export const DIO_TIME_STOP_MS = 1500;
export const DIO_FROZEN_DAMAGE_FACTOR = 0.5;
export const DIO_ALARM_RANGE = 220;
export const DIO_ALARM_HEIGHT = 96;
export const DIO_ALARM_DAMAGE = 44;

export function dioAlarmHits(distanceX: number, distanceY: number): boolean {
  return Math.abs(distanceX) <= DIO_ALARM_RANGE && Math.abs(distanceY) <= DIO_ALARM_HEIGHT;
}

export class DioTimeStop {
  owner: boolean | null = null;
  remaining = 0;
  private usedFollowup = false;

  ownsTimeStop(side: boolean): boolean { return this.owner === side && this.remaining > 0; }

  canUseFollowup(side: boolean): boolean { return this.ownsTimeStop(side) && !this.usedFollowup; }

  tryFollowup(side: boolean): boolean {
    if (!this.canUseFollowup(side)) return false;
    this.usedFollowup = true;
    return true;
  }

  begin(owner: boolean): boolean {
    if (this.owner !== null) return false;
    this.owner = owner;
    this.remaining = DIO_TIME_STOP_MS;
    return true;
  }

  step(delta: number): boolean {
    if (this.owner === null) return false;
    this.remaining -= Math.max(0, delta);
    if (this.remaining > 0) return false;
    this.reset();
    return true;
  }

  reset() {
    this.owner = null;
    this.remaining = 0;
    this.usedFollowup = false;
  }

  isFrozen(side: boolean): boolean {
    return this.owner !== null && side !== this.owner;
  }

  outgoingDamage(attacker: boolean, damage: number): number {
    if (this.owner === null) return damage;
    if (attacker !== this.owner) return 0;
    return damage > 0 ? Math.max(1, Math.floor(damage * DIO_FROZEN_DAMAGE_FACTOR)) : 0;
  }
}

export const DIO_ALARM_ADVANCE_MS = 190;

export function dioAlarmMotion(startX:number,startY:number,goalX:number,goalY:number,facing:1|-1,elapsed:number) {
  const t=Math.max(0,Math.min(1,elapsed / DIO_ALARM_ADVANCE_MS));
  const mix=(a:number,b:number)=>a+(b-a)*t;
  const bow=Math.sin(Math.PI*t);
  return {
    x:mix(startX,goalX), y:mix(startY,goalY)-34*bow,
    frame:t<.31?0:t<.62?1:2,
    angle: facing*(-13+13*t),
    scale:.60+.40*Math.min(1,t*3),
  };
}

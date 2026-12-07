/** Match-local clock: pausing Training/Versus doesn't consume the window. */
export const DIO_TIME_STOP_MS = 1500;
export const DIO_FROZEN_DAMAGE_FACTOR = 0.5;

export class DioTimeStop {
  owner: boolean | null = null;
  remaining = 0;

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

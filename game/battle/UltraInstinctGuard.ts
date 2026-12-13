export function isLocalUltraInstinctGuard(key: string, level: number, online: boolean) {
  return key === "goku" && level === 2 && !online;
}

export function ultraInstinctGuardDamage(base: number, parry: boolean) {
  return Math.floor(base * (parry ? 10 : 15) / 100);
}

export function ultraInstinctParry(input: {
  ranged: boolean; signatureDodge: boolean; age: number; window: number; used: boolean;
}) {
  if (input.used || input.age < 0) return false;
  return input.ranged ? input.signatureDodge : input.age < input.window;
}

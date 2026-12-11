import type { CharacterData } from "../types";

export function specialKiCost(isSuper: boolean): number {
  return isSuper ? 100 : 50;
}

export function maxTransformLevel(data: Pick<CharacterData, "key" | "baseKey">): number {
  const key = data.key === "custom_999" ? data.baseKey || "goku" : data.key;
  return ["goku", "vegeta", "naruto", "gohan", "luffy"].includes(key) ? 2 : 1;
}

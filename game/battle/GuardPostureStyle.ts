/** Guard-break feedback lives in the existing posture slot, not over the arena. */
export function guardPostureStyle(pressure: number, broken: boolean, isP1: boolean) {
  if (broken || pressure >= 1) return { text: "Guarda quebrada", color: "#fca5a5", bar: 0xff2200 };
  if (pressure >= .85) return {
    text: isP1 ? "⚠️ POSTURA CRÍTICA!" : "POSTURA CRÍTICA! ⚠️", color: "#ff3333", bar: 0xff2200,
  };
  if (pressure >= .5) return {
    text: isP1 ? "🛡️ INSTÁVEL" : "INSTÁVEL 🛡️", color: "#f59e0b", bar: 0xf39c12,
  };
  return { text: isP1 ? "🛡️ POSTURA" : "POSTURA 🛡️", color: "#94a3b8", bar: 0x3498db };
}

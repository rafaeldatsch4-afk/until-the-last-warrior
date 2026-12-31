export interface CardNameLayout {
  text: string;
  twoLines: boolean;
}

/**
 * Splits long multi-word character names cleanly into two balanced lines
 * so narrow selection cards never overflow while keeping short names untouched.
 */
export function formatCardName(name: string, maxCharsSingleLine = 12): CardNameLayout {
  const trimmed = name.trim();
  if (trimmed.length <= maxCharsSingleLine || !trimmed.includes(" ")) {
    return { text: trimmed, twoLines: false };
  }
  const words = trimmed.split(/\s+/);
  if (words.length === 2) {
    return { text: `${words[0]}\n${words[1]}`, twoLines: true };
  }
  let bestIdx = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const left = words.slice(0, i).join(" ");
    const right = words.slice(i).join(" ");
    const diff = Math.abs(left.length - right.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return {
    text: `${words.slice(0, bestIdx).join(" ")}\n${words.slice(bestIdx).join(" ")}`,
    twoLines: true,
  };
}

/**
 * Computes a horizontal/uniform scale multiplier <= 1 so text never exceeds maxWidth.
 */
export function fitTextScale(measuredWidth: number, maxWidth: number): number {
  if (measuredWidth <= 0 || maxWidth <= 0 || measuredWidth <= maxWidth) return 1;
  return maxWidth / measuredWidth;
}

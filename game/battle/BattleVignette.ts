/** Alpha of the high-quality battle vignette in screen space. */
export function fillVignetteAlpha(pixels: Uint8ClampedArray, width: number, height: number) {
  const radius = 0.9;
  const strength = 0.3;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height - 0.5;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width - 0.5;
      const distance = Math.hypot(u, v);
      const alpha = Math.sin(distance / radius * Math.PI * strength) ** 3;
      pixels[(y * width + x) * 4 + 3] = Math.round(255 * alpha);
    }
  }
}

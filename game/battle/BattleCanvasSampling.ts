/** True when the browser can expand every canvas pixel to an equal device-pixel block. */
export function hasAlignedIntegerUpscale(
  width: number, height: number,
  bounds: Pick<DOMRect, "x" | "y" | "width" | "height">,
  dpr: number,
) {
  if (width <= 0 || height <= 0) return false;
  const deviceWidth = bounds.width * dpr;
  const deviceHeight = bounds.height * dpr;
  const multiple = Math.round(deviceWidth / width);
  const aligned = (value: number) => Math.abs(value - Math.round(value)) < 0.02;
  return multiple >= 2 &&
    Math.abs(deviceWidth - width * multiple) < 0.02 &&
    Math.abs(deviceHeight - height * multiple) < 0.02 &&
    aligned(bounds.x * dpr) && aligned(bounds.y * dpr);
}

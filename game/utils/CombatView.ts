type Point = { x: number; y: number };

export function webSegment(wrist: Point, chest: Point, progress: number): Point {
  return {
    x: wrist.x + (chest.x - wrist.x) * progress,
    y: wrist.y + (chest.y - wrist.y) * progress,
  };
}

export function fitJumpView(top: number, floor: number, height: number, zoom: number, centerY: number) {
  const halfHeight = Math.max(1, height / 2 - 16);
  const fittedZoom = Math.min(zoom, 2 * halfHeight / Math.max(1, floor - top));
  const radius = halfHeight / fittedZoom;
  return { zoom: fittedZoom, centerY: Math.max(floor - radius, Math.min(centerY, top + radius)) };
}

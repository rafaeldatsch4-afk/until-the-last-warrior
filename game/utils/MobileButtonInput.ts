/** Phaser Pointer.id is stable for the lifetime of a touch (not the touch-array index). */
export class MobileButtonInput {
  private owners = new Map<number, string>();
  private buttons = new Map<string, { down: () => void; up: (cancelled: boolean) => void }>();

  register(name: string, down: () => void, up: (cancelled: boolean) => void) {
    this.buttons.set(name, { down, up });
  }

  press(id: number, name: string) {
    if (this.owners.has(id) || !this.buttons.has(name)) return;
    const held = [...this.owners.values()].includes(name);
    this.owners.set(id, name);
    if (!held) this.buttons.get(name)!.down();
  }

  release(id: number, cancelled = false) {
    const name = this.owners.get(id);
    if (!name) return;
    this.owners.delete(id);
    if (![...this.owners.values()].includes(name)) this.buttons.get(name)!.up(cancelled);
  }

  reconcile(isDown: (id: number) => boolean) {
    for (const id of this.owners.keys()) if (!isDown(id)) this.release(id, true);
  }

  reset() {
    for (const id of this.owners.keys()) this.release(id, true);
  }
}

export interface ButtonCircle { x: number; y: number; radius: number }
export interface ButtonBounds { left: number; right: number; top: number; bottom: number }
export interface ButtonPoint { x: number; y: number }

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const validScale = (scale: number | undefined) => typeof scale === 'number' && Number.isFinite(scale) ? scale : 1;
export const containsButton = (bounds: ButtonBounds, circle: ButtonCircle) =>
  circle.x - circle.radius >= bounds.left && circle.x + circle.radius <= bounds.right &&
  circle.y - circle.radius >= bounds.top && circle.y + circle.radius <= bounds.bottom;

export function clampButton<T extends ButtonPoint>(point: T, radius: number, bounds: ButtonBounds): T {
  const fit = (value: number, min: number, max: number) => min > max ? (min + max) / 2
    : Number.isFinite(value) ? clamp(value, min, max) : (min + max) / 2;
  return { ...point, x: fit(point.x, bounds.left + radius, bounds.right - radius),
    y: fit(point.y, bounds.top + radius, bounds.bottom - radius) };
}

/** Compact two-row cluster keeps the center of the arena clear by default. */
export function compactActionGrid(bounds: ButtonBounds, preferred: ButtonPoint | undefined, requestedScale?: number) {
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  const scale = clamp(validScale(requestedScale), .85, Math.max(.85, Math.min(1.35, width / 610, height / 260)));
  const primary = Math.round(34 * scale);
  const secondary = Math.round(27 * scale);
  const column = primary + secondary + 8;
  const row = column + 3;
  // The old boot default was an absolute canvas position, not a user override.
  const customAnchor = preferred && Number.isFinite(preferred.x) && Number.isFinite(preferred.y) &&
    (preferred.x !== 810 || preferred.y !== 380);
  const x = clamp(customAnchor ? preferred.x : bounds.right - primary - 8,
    (bounds.left + bounds.right) / 2 + 2 * column + secondary, bounds.right - primary);
  const y = clamp(customAnchor ? preferred.y : bounds.bottom - primary - 8,
    bounds.top + row + secondary, bounds.bottom - primary);
  return { x, y, column, row, primary, secondary };
}
export function buttonsOverlap(a: ButtonCircle, b: ButtonCircle) {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius + 4;
}

/** Keep valid custom positions; never load a layout with overlapping touch targets. */
export function safeButtonLayout(defaults: ButtonCircle[], saved: unknown[], bounds?: ButtonBounds, reserved: ButtonCircle[] = []) {
  const result = defaults.map(p => ({ ...p }));
  // Unusually large HUD scales can also make default targets overlap.
  result.forEach((p, i) => {
    while (result.slice(0, i).some(other => buttonsOverlap(p, other))) p.y -= p.radius * 2 + 4;
  });
  saved.forEach((value, i) => {
    if (!value || typeof value !== 'object' || i >= result.length) return;
    const { x, y } = value as { x?: unknown; y?: unknown };
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const candidate = { ...result[i], x, y };
    if ((!bounds || containsButton(bounds, candidate)) && !reserved.some(other => buttonsOverlap(candidate, other)) &&
      !result.some((other, j) => j !== i && buttonsOverlap(candidate, other))) result[i] = candidate;
  });
  return result;
}

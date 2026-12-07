export const MAIN_MENU_COUNT = 7;
export const MAIN_MENU_BUTTON = { width: 244, height: 38, pitch: 45, hitHeight: 44 } as const;

export function mainMenuLayout(bounds: { left: number; right: number; top: number; bottom: number }, version?: { width: number; height: number }) {
  const { left, right, top, bottom } = bounds;
  const width = right - left;
  const height = bottom - top;
  const gap = 12;
  const { width: buttonWidth, height: buttonHeight, pitch } = MAIN_MENU_BUTTON;
  const menuHeight = (MAIN_MENU_COUNT - 1) * pitch + buttonHeight;
  const menuScale = Math.min(1, (width * .48 - gap) / buttonWidth, (height - 16) / menuHeight);
  const menuX = right - gap - buttonWidth * menuScale;
  const menuY = top + (height - menuHeight * menuScale) / 2;
  const brandWidth = menuX - left - gap * 2;
  const brandX = left + gap + brandWidth / 2;

  const coinY = top + 20;
  const arenaScale = Math.min(1, brandWidth / 272);
  const versionX = left + gap;
  const versionY = bottom - 2;
  const arenaLeft = brandX - 136 * arenaScale;
  const arenaY = version && versionX + version.width + 8 > arenaLeft
    ? Math.min(bottom - 20, versionY - version.height - 22 * arenaScale - 6)
    : bottom - 20;
  const brandTop = coinY + 25;
  const brandBottom = arenaY - 27;
  return {
    menuX, menuY, menuScale,
    versionX, versionY,
    brandX, coinY, arenaY,
    brandY: (brandTop + brandBottom) / 2,
    brandScale: Math.min(1, brandWidth / 326, (brandBottom - brandTop) / 180),
    arenaScale,
  };
}

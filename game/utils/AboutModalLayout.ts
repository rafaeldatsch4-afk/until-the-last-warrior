export interface AboutBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface AboutModalMetrics {
  cx: number;
  cy: number;
  panelLeft: number;
  panelTop: number;
  panelW: number;
  panelH: number;
  headerH: number;
  footerH: number;
  headerCenterY: number;
  footerCenterY: number;
  closeX: number;
  closeY: number;
  closeTouchSize: number;
  backBtnW: number;
  backBtnH: number;
  backBtnTouchW: number;
  backBtnTouchH: number;
  viewportLeft: number;
  viewportRight: number;
  viewportTop: number;
  viewportBottom: number;
  viewportWidth: number;
  viewportHeight: number;
  contentX: number;
  contentWidth: number;
  scrollbarX: number;
  scrollbarTrackTop: number;
  scrollbarTrackHeight: number;
  hintY: number;
}

export interface AboutScrollbarThumb {
  visible: boolean;
  y: number;
  height: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Pure deterministic layout for the "Sobre o jogo" modal inside Phaser's 960x540 camera.
 * Keeps header (title + X) and footer (Voltar) pinned inside safe bounds while giving
 * the scrollable body >= 120px height on compact landscape viewports (844x390 / 667x375).
 */
export function aboutModalLayout(bounds: AboutBounds): AboutModalMetrics {
  const safeW = Math.max(320, bounds.right - bounds.left);
  const safeH = Math.max(240, bounds.bottom - bounds.top);

  const panelW = Math.min(720, Math.max(300, Math.min(safeW - 24, Math.max(460, safeW - 24))));
  const panelH = Math.min(430, Math.max(228, Math.min(safeH - 20, Math.max(260, safeH - 20))));

  const cx = (bounds.left + bounds.right) / 2;
  const cy = (bounds.top + bounds.bottom) / 2;
  const panelLeft = cx - panelW / 2;
  const panelTop = cy - panelH / 2;

  const headerH = Math.min(54, Math.max(46, Math.round(panelH * 0.14)));
  const footerH = Math.min(56, Math.max(48, Math.round(panelH * 0.15)));

  const headerCenterY = panelTop + headerH / 2;
  const footerCenterY = panelTop + panelH - footerH / 2;

  const closeTouchSize = 44;
  const closeX = panelLeft + panelW - 28;
  const closeY = headerCenterY;

  const backBtnW = 160;
  const backBtnH = 38;
  const backBtnTouchW = 172;
  const backBtnTouchH = 44;

  const innerPadX = 24;
  const scrollbarGutter = 18;
  const viewportTop = panelTop + headerH + 6;
  const viewportBottom = panelTop + panelH - footerH - 6;
  const viewportHeight = Math.max(120, viewportBottom - viewportTop);
  const viewportLeft = panelLeft + innerPadX;
  const viewportRight = panelLeft + panelW - innerPadX - scrollbarGutter;
  const viewportWidth = Math.max(220, viewportRight - viewportLeft);

  return {
    cx,
    cy,
    panelLeft,
    panelTop,
    panelW,
    panelH,
    headerH,
    footerH,
    headerCenterY,
    footerCenterY,
    closeX,
    closeY,
    closeTouchSize,
    backBtnW,
    backBtnH,
    backBtnTouchW,
    backBtnTouchH,
    viewportLeft,
    viewportRight,
    viewportTop,
    viewportBottom,
    viewportWidth,
    viewportHeight,
    contentX: viewportLeft + 2,
    contentWidth: Math.max(200, viewportWidth - 8),
    scrollbarX: panelLeft + panelW - 18,
    scrollbarTrackTop: viewportTop + 4,
    scrollbarTrackHeight: Math.max(40, viewportHeight - 8),
    hintY: footerCenterY - footerH / 2 - 11,
  };
}

export function clampAboutScroll(
  offset: number,
  contentHeight: number,
  viewportHeight: number,
): number {
  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  if (!Number.isFinite(offset)) return 0;
  return clamp(offset, 0, maxScroll);
}

export function computeScrollbarThumb(
  offset: number,
  contentHeight: number,
  viewportHeight: number,
  trackTop: number,
  trackHeight: number,
): AboutScrollbarThumb {
  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  if (maxScroll <= 1 || trackHeight <= 0 || contentHeight <= 0) {
    return { visible: false, y: trackTop, height: trackHeight };
  }
  const ratio = clamp(viewportHeight / contentHeight, 0.14, 1);
  const thumbHeight = Math.max(26, Math.round(trackHeight * ratio));
  const clamped = clamp(offset, 0, maxScroll);
  const travel = Math.max(0, trackHeight - thumbHeight);
  const y = trackTop + (clamped / maxScroll) * travel;
  return { visible: true, y, height: thumbHeight };
}

export function isPointInViewport(
  x: number,
  y: number,
  vp: { left: number; right: number; top: number; bottom: number },
): boolean {
  return x >= vp.left && x <= vp.right && y >= vp.top && y <= vp.bottom;
}

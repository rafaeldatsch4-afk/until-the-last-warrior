export interface VisibleViewport { top: number; left: number; width: number; height: number }
export function viewportBounds(viewport: {offsetTop: number; offsetLeft: number; width: number; height: number} | null | undefined,
  width: number, height: number): VisibleViewport {
  return viewport ? {top: viewport.offsetTop, left: viewport.offsetLeft, width: viewport.width, height: viewport.height} :
    {top: 0, left: 0, width, height};
}
export function readVisibleViewport(): VisibleViewport {
  if (typeof window === "undefined") return {top: 0, left: 0, width: 0, height: 0};
  return viewportBounds(window.visualViewport, window.innerWidth, window.innerHeight);
}
export function scrollFieldIntoView() {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement && field.closest('[role="dialog"]')) {
    field.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }
}

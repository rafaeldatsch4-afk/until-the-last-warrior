// A preview texture keeps native raster pixels; the editor still lays out the
// figure and its pedestal in the same logical game coordinates.
export type PreviewTexture = { previewResolution?: number };

export const previewArtScale = (logicalScale: number, texture: PreviewTexture) =>
  logicalScale / (texture.previewResolution ?? 1);

export const previewOriginY = (frameHeight: number, texture: PreviewTexture, groundOffset = 0) =>
  .70 + groundOffset * (texture.previewResolution ?? 1) / frameHeight;

export const previewMotionResolution = (sourceResolution: number | undefined) =>
  sourceResolution && sourceResolution >= 2 ? 2 : 1;

export const COVER_MAX_WIDTH = 1600;
export const COVER_ASPECT = 16 / 10;
export const COVER_ZOOM_MIN = 1;
export const COVER_ZOOM_MAX = 3;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export type CoverLayout = {
  scale: number;
  offsetX: number;
  offsetY: number;
  dispW: number;
  dispH: number;
};

/** Zoom 1 cobre o quadro 16:10. O foco é o ponto da foto que fica no centro. */
export function coverLayout(
  frameW: number,
  frameH: number,
  imgW: number,
  imgH: number,
  zoom: number,
  focusX: number,
  focusY: number,
): CoverLayout | null {
  if (frameW <= 0 || frameH <= 0 || imgW <= 0 || imgH <= 0) return null;
  const safeZoom = clamp(zoom, COVER_ZOOM_MIN, COVER_ZOOM_MAX);
  const scale = Math.max(frameW / imgW, frameH / imgH) * safeZoom;
  const dispW = imgW * scale;
  const dispH = imgH * scale;
  return {
    scale,
    dispW,
    dispH,
    offsetX: clamp(frameW / 2 - focusX * dispW, frameW - dispW, 0),
    offsetY: clamp(frameH / 2 - focusY * dispH, frameH - dispH, 0),
  };
}

export function focusFromOffset(
  frameW: number,
  frameH: number,
  dispW: number,
  dispH: number,
  offsetX: number,
  offsetY: number,
) {
  return {
    x: dispW > 0 ? (frameW / 2 - offsetX) / dispW : 0.5,
    y: dispH > 0 ? (frameH / 2 - offsetY) / dispH : 0.5,
  };
}

export type SourceRect = { x: number; y: number; w: number; h: number };

export function sourceRect(
  frameW: number,
  frameH: number,
  imgW: number,
  imgH: number,
  offsetX: number,
  offsetY: number,
  scale: number,
): SourceRect {
  const w = Math.min(imgW, frameW / scale);
  const h = Math.min(imgH, frameH / scale);
  return {
    w,
    h,
    x: clamp(-offsetX / scale, 0, Math.max(0, imgW - w)),
    y: clamp(-offsetY / scale, 0, Math.max(0, imgH - h)),
  };
}

/** Não amplia foto menor que 1600. A altura acompanha 16:10. */
export function outputSize(srcW: number) {
  const width = Math.max(2, Math.min(COVER_MAX_WIDTH, Math.round(srcW)));
  const height = Math.max(2, Math.round(width / COVER_ASPECT));
  return { width, height };
}

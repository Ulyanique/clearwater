export function resizeTarget<T extends { w: number; h: number }>(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  current: T | undefined,
  width: number,
  height: number,
  scale: number,
  allocate: (w: number, h: number) => T,
) {
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale));
  if (current?.w === w && current.h === h) return current;
  const target = allocate(w, h);
  canvas.width = w;
  canvas.height = h;
  return target;
}

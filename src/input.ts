import { isTap, moveCamera, type cameraBasis } from "./camera";
export function bindInput(
  canvas: HTMLCanvasElement,
  cam: Parameters<typeof moveCamera>[0],
  tap: (x: number, y: number, stroke?: "start" | "move") => void,
  finish: () => void,
  drawing = () => false,
) {
  const controller = new AbortController();
  const { signal } = controller;
  let drag: {
    drawing: boolean;
    id: number;
    x: number;
    y: number;
    start: PointerEvent;
  } | null = null;
  function cancel() {
    drag = null;
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (drag) return;
      canvas.setPointerCapture(e.pointerId);
      drag = {
        drawing: drawing() || e.shiftKey,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        start: e,
      };
      if (drag.drawing) tap(drag.x, drag.y, "start");
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (drag?.id !== e.pointerId) return;
      if (drag.drawing) tap(e.clientX, e.clientY, "move");
      else
        moveCamera(
          cam,
          e.clientX - drag.x,
          e.clientY - drag.y,
          Math.min(canvas.clientWidth, canvas.clientHeight),
        );
      drag.x = e.clientX;
      drag.y = e.clientY;
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (drag?.id !== e.pointerId) return;
      const { start } = drag;
      if (
        !drag.drawing &&
        isTap(
          e.clientX - start.clientX,
          e.clientY - start.clientY,
          e.timeStamp - start.timeStamp,
        )
      )
        tap(e.clientX, e.clientY);
      cancel();
      finish();
    },
    { signal },
  );
  for (const name of ["pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(
      name,
      (e) => {
        if (drag?.id === e.pointerId) cancel();
      },
      { signal },
    );
  return {
    get drawing() {
      return !!drag?.drawing;
    },
    get dragging() {
      return !!drag;
    },
    cancel,
    dispose() {
      cancel();
      controller.abort();
    },
  };
}

export function projectDrop(
  nx: number,
  ny: number,
  B: ReturnType<typeof cameraBasis>,
  fov: number,
  aspect: number,
  center: number[],
  size: number,
) {
  const tf = Math.tan(fov / 2);
  const d = B.f.map((x, i) => x + nx * aspect * tf * B.r[i] + ny * tf * B.u[i]);
  if (B.pos[1] < 0 ? d[1] <= 0.01 : !(d[1] < -0.01)) return null;
  const t = -B.pos[1] / d[1];
  const u = (B.pos[0] + d[0] * t - center[0]) / size + 0.5;
  const v = (B.pos[2] + d[2] * t - center[1]) / size + 0.5;
  if (u < 0.05 || u > 0.95 || v < 0.05 || v > 0.95) return null;
  return [u, v, 0.022, 0.07];
}

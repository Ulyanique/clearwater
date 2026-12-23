import type { Frame, Settings, Output } from "./contracts";
export type Reply =
  | { type: "ready" }
  | { type: "status"; message: string; rocks: boolean }
  | { type: "sound"; data: Parameters<Output["sound"]>[0] }
  | { type: "stats"; data: Parameters<Output["stats"]> }
  | { type: "frame"; bitmap: ImageBitmap }
  | { type: "failed"; message: string };
export function startWorker(
  canvas: HTMLCanvasElement,
  config: Settings,
  bed: string,
  output: Output,
  signal: AbortSignal,
  begin: () => void,
  present: (screen: HTMLCanvasElement) => void,
  recover: () => void,
) {
  const code = document.getElementById("workerSource")?.textContent;
  if (
    !code ||
    typeof Worker === "undefined" ||
    typeof OffscreenCanvas === "undefined"
  )
    return;
  // Keep the input canvas reusable for Safe/Lagoon and context restoration.
  const screen = document.createElement("canvas");
  const display = screen.getContext("bitmaprenderer");
  if (!display) return;
  const url = URL.createObjectURL(
    new Blob([code], { type: "text/javascript" }),
  );
  let worker: Worker;
  try {
    worker = new Worker(url);
  } catch {
    return;
  } finally {
    URL.revokeObjectURL(url);
  }
  let busy = false;
  screen.style.pointerEvents = "none";
  screen.dataset.renderer = "worker";
  screen.style.visibility = "hidden";
  canvas.after(screen);
  signal.addEventListener(
    "abort",
    () => {
      worker.terminate();
      screen.remove();
    },
    { once: true },
  );
  worker.addEventListener("messageerror", recover, { signal });
  output.status("Preparing Full · worker…", false);
  worker.addEventListener(
    "error",
    (e) => {
      e.preventDefault();
      recover();
    },
    { signal },
  );
  worker.addEventListener(
    "message",
    ({ data }: MessageEvent<Reply>) => {
      switch (data.type) {
        case "ready":
          begin();
          break;
        case "status":
          output.status(data.message, data.rocks);
          break;
        case "sound":
          output.sound(data.data);
          break;
        case "stats":
          output.stats(...data.data);
          break;
        case "failed":
          console.warn(data.message);
          recover();
          break;
        case "frame":
          if (screen.width !== data.bitmap.width)
            screen.width = data.bitmap.width;
          if (screen.height !== data.bitmap.height)
            screen.height = data.bitmap.height;
          try {
            display.transferFromImageBitmap(data.bitmap);
          } catch {
            data.bitmap.close();
            recover();
            return;
          }
          screen.style.visibility = "visible";
          busy = false;
          present(screen);
          break;
      }
    },
    { signal },
  );
  worker.postMessage({ config, bed });
  // One outstanding packet: input stays live without accumulating stale frames.
  return {
    available: () => !busy,
    draw(frame: Frame) {
      busy = true;
      worker.postMessage({ frame });
    },
  };
}

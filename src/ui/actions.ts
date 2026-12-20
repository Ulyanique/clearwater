import { configuration } from "./configuration";
import type { bindPanel } from "./scenePanel";
export function bindActions(
  controls: ReturnType<typeof bindPanel>,
  signal: AbortSignal,
) {
  const get = (id: string) => document.getElementById(id)!;
  const config = configuration(controls, signal);
  const notice = get("notice");
  function download(href: string, name: string) {
    const link = document.createElement("a");
    link.href = href;
    link.download = name;
    link.click();
  }
  get("save").addEventListener(
    "click",
    () =>
      download(
        "data:application/json;charset=utf-8," +
          encodeURIComponent(config.serialize()),
        "clearwater.json",
      ),
    { signal },
  );
  const file = get("file") as HTMLInputElement;
  get("load").addEventListener("click", () => file.click(), { signal });
  file.addEventListener(
    "change",
    async () => {
      const entry = file.files?.[0];
      if (!entry) return;
      try {
        if (entry.size > 8192) throw Error();
        const text = await entry.text();
        if (signal.aborted) return;
        notice.textContent = config.restore(text);
      } catch {
        notice.textContent = "Invalid scene file";
      } finally {
        file.value = "";
      }
    },
    { signal },
  );
  get("expand").addEventListener(
    "click",
    async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        notice.textContent = "Fullscreen is unavailable here";
      }
    },
    { signal },
  );
  let capture = false;
  get("capture").addEventListener(
    "click",
    () => {
      capture = true;
    },
    { signal },
  );
  return (canvas: HTMLCanvasElement) => {
    if (capture) {
      capture = false;
      download(canvas.toDataURL("image/png"), "clearwater.png");
    }
  };
}

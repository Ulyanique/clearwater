import { paint } from "./range";
import type { bindPanel } from "./scenePanel";
export function bindActions(
  controls: ReturnType<typeof bindPanel>,
  signal: AbortSignal,
  query: URLSearchParams,
) {
  const get = (id: string) => document.getElementById(id)!;
  const quality = get("quality") as HTMLSelectElement,
    scale = get("scale") as HTMLInputElement,
    glare = get("glare") as HTMLInputElement,
    monitor = get("monitor") as HTMLInputElement;
  const notice = get("notice");
  quality.value = query.get("quality") ?? "auto";
  if (!quality.value) quality.value = "auto";
  scale.value = String(Math.round(Number(query.get("scale") ?? 0.85) * 100));
  monitor.checked = query.has("debug");
  glare.checked = !query.has("noglare");
  function display() {
    get("scaleRow").hidden = quality.value !== "custom";
    paint(scale);
    glare.disabled = quality.value === "low";
    if (glare.disabled) glare.checked = false;
  }
  display();
  quality.addEventListener("input", display, { signal });
  scale.addEventListener("input", display, { signal });
  get("apply").addEventListener(
    "click",
    () => {
      query.set("quality", quality.value);
      query.set("scale", String(scale.valueAsNumber / 100));
      if (glare.checked) query.delete("noglare");
      else query.set("noglare", "");
      if (monitor.checked) query.set("debug", "");
      else query.delete("debug");
      notice.textContent = controls.panel.dispatchEvent(
        new Event("displaychange", { cancelable: true }),
      )
        ? "Display settings applied"
        : "Could not apply display settings";
    },
    { signal },
  );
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
          encodeURIComponent(controls.serialize()),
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
        controls.restore(text);
        notice.textContent = "Scene imported";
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

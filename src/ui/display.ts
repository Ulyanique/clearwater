import { paint } from "./range";
import type { bindPanel } from "./scenePanel";
export function bindDisplay(
  controls: ReturnType<typeof bindPanel>,
  signal: AbortSignal,
  query: URLSearchParams,
) {
  const get = (id: string) => document.getElementById(id)!;
  const quality = get("quality") as HTMLSelectElement,
    scale = get("scale") as HTMLInputElement,
    glare = get("glare") as HTMLInputElement,
    monitor = get("monitor") as HTMLInputElement;
  const shader = get("shader") as HTMLSelectElement;
  shader.value = query.has("safe")
    ? "safe"
    : query.has("full")
      ? "full"
      : query.has("lagoon") ||
          (!query.has("t") && /Windows NT/.test(navigator.userAgent))
        ? "lagoon"
        : "full";
  function explain() {
    get("optics").hidden = shader.value !== "lagoon";
    get("shaderNote").textContent =
      shader.value === "full"
        ? "Shore & underwater life. May stall some drivers. Reload to undo."
        : "Open water only · shore and wildlife disabled.";
  }
  explain();
  shader.addEventListener("change", explain, { signal });
  const causMode = get("causMode") as HTMLSelectElement;
  causMode.value = query.get("caustics") ?? "auto";
  if (!causMode.value) causMode.value = "auto";
  get("applyShader").addEventListener("click", () => get("apply").click(), {
    signal,
  });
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
      if (causMode.value === "eco" || causMode.value === "rgb")
        query.set("caustics", causMode.value);
      else query.delete("caustics");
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
}

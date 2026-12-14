import { bindActions } from "./actions";
import { bindPanel } from "./scenePanel";
export function mountUI(
  fixed: boolean,
  debug: boolean,
  query = new URLSearchParams(location.search),
) {
  const controller = new AbortController();
  const hint = document.getElementById("hint")!;
  const error = document.getElementById("err")!;
  const statsBox = document.getElementById("dbg")!;
  hint.hidden = fixed;
  statsBox.hidden = !debug;
  const timer = window.setTimeout(hideHint, 6000);
  function hideHint() {
    window.clearTimeout(timer);
    hint.classList.add("off");
  }
  function fail(message: string) {
    error.hidden = false;
    error.textContent += message + "\n";
  }
  window.addEventListener(
    "error",
    (e) =>
      fail(
        e.message +
          (e.filename
            ? `\n  @ ${e.filename.split("/").pop()}:${e.lineno}`
            : ""),
      ),
    { signal: controller.signal },
  );
  const controls = bindPanel(controller.signal, hideHint, fixed);
  const amount = Number(query.get("leaves") ?? NaN);
  if (Number.isInteger(amount) && amount >= 0 && amount <= 100) {
    const field = controls.panel.querySelector<HTMLInputElement>("#leaves")!;
    field.valueAsNumber = amount;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const preset = query.get("weather");
  if (preset) {
    controls.weather.preset(preset);
    controls.panel.querySelector("form")!.dispatchEvent(new Event("input"));
  }
  const hour = Number(query.get("hour") ?? NaN);
  const clouds = Number(query.get("clouds") ?? NaN);
  if ((hour >= 0 && hour < 24) || (clouds >= 0 && clouds <= 100)) {
    const sky = controls.sky.settings();
    if (hour >= 0 && hour < 24) {
      sky.minutes = Math.floor(hour * 60);
      sky.clock = true;
      sky.auto = false;
    }
    if (clouds >= 0 && clouds <= 100) sky.clouds = Math.round(clouds);
    controls.sky.apply(sky);
    controls.panel.querySelector("form")!.dispatchEvent(new Event("input"));
  }
  return {
    capture: bindActions(controls, controller.signal, query),
    panel: controls.panel,
    daylight: controls.sky.sample,
    setDebug(enabled: boolean) {
      debug = enabled;
      statsBox.hidden = !debug;
      statsBox.textContent = "";
    },
    fail,
    clearError() {
      error.textContent = "";
      error.hidden = true;
    },
    hideHint,
    get state() {
      return controls.state;
    },
    showPanel() {
      controls.panel.hidden = fixed;
    },
    hidePanel() {
      controls.panel.hidden = true;
    },
    stats(ms: number, w: number, h: number, quality: number, details = "") {
      if (debug)
        statsBox.textContent =
          `${ms > 0 ? (1000 / ms).toFixed(0) : "—"} fps · ${w}×${h} · q ${quality.toFixed(2)}` +
          (details
            ? `\n${ms > 0 ? ms.toFixed(1) + " ms / frame" : "Fixed time"}\n${details}`
            : "");
    },
    dispose() {
      controller.abort();
      window.clearTimeout(timer);
    },
  };
}

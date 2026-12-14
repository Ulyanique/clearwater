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
  return {
    capture: bindActions(controls, controller.signal, query),
    panel: controls.panel,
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

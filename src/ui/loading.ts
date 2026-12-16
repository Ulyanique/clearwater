// The overlay lives in the static HTML so it can paint before WebGL startup.
export function loadingScreen(fixed: boolean, signal: AbortSignal) {
  const root = document.getElementById("loading");
  if (!root) return;
  if (fixed) {
    root.hidden = true;
    return;
  }
  const text = root.querySelector("#stage")!;
  let task = 0;
  function finish() {
    root!.classList.add("done");
  }
  signal.addEventListener(
    "abort",
    () => {
      window.cancelAnimationFrame(task);
      finish();
    },
    { once: true },
  );
  return {
    begin(start: () => void) {
      // Let the browser commit a paint before synchronous driver calls.
      task = window.requestAnimationFrame(() => {
        text.textContent = "Preparing water shaders…";
        task = window.requestAnimationFrame(start);
      });
    },
    stage(message: string) {
      text.textContent = message;
    },
    finish,
  };
}

import { FrameHistory } from "../performance/pacing";
// Sample completed presentations, not worker submissions or GPU timer queries.
export function diagnostics(
  signal: AbortSignal,
  thread: string,
  limit: () => number,
) {
  const button = document.getElementById(
    "copyPerformance",
  ) as HTMLButtonElement;
  const text = document.getElementById(
    "performanceText",
  ) as HTMLTextAreaElement;
  let resources: import("../performance/resources").ResourceReport | undefined;
  const frames = new FrameHistory();
  const start = performance.now();
  let firstFrameMs: number | undefined,
    last: number | undefined,
    cap = limit(),
    width = 0,
    height = 0,
    profile = "";
  function reset() {
    last = undefined;
    frames.add(0);
    button.disabled = true;
    text.hidden = true;
  }
  reset();
  document.addEventListener("visibilitychange", reset, { signal });
  signal.addEventListener("abort", reset, { once: true });
  text.addEventListener("keydown", (e) => e.stopPropagation(), { signal });
  button.addEventListener(
    "click",
    async () => {
      text.value = JSON.stringify(
        {
          version: 1,
          thread,
          shader: document.getElementById("activeShader")!.textContent,
          width,
          height,
          fpsLimit: cap,
          firstFrameMs,
          presentationMs: frames.snapshot(),
          profile,
          resources,
        },
        null,
        2,
      );
      text.hidden = false;
      text.select();
      const notice = document.getElementById("notice")!;
      try {
        await navigator.clipboard.writeText(text.value);
        notice.textContent = "Performance copied";
      } catch {
        notice.textContent = "Select report and copy manually";
      }
    },
    { signal },
  );
  return {
    stats(details: string, report?: typeof resources) {
      resources = report;
      profile = details;
    },
    present(canvas: HTMLCanvasElement) {
      const now = performance.now();
      firstFrameMs ??= now - start;
      if (
        cap !== limit() ||
        width !== canvas.width ||
        height !== canvas.height
      ) {
        reset();
        cap = limit();
        width = canvas.width;
        height = canvas.height;
      }
      if (last !== undefined) {
        frames.add((now - last) / 1000);
        if (button.disabled) button.disabled = false;
      }
      last = now;
    },
  };
}

// Limit physical pixels (including DPR) before we have any GPU timings.
// A fast screen can still have a slow GPU, especially in a virtual machine.
export function initialScale(width: number, height: number, dpr: number) {
  return Math.min(0.65, Math.sqrt(250_000 / Math.max(1, width * height)) / dpr);
}
export class Startup {
  private fast = 0;
  sample(seconds: number, scale: number, goal: number) {
    if (seconds <= 0) return scale;
    if (seconds > 0.024) {
      this.fast = 0;
      return seconds > 0.033
        ? Math.max(Math.min(0.16, scale), scale * 0.75)
        : scale;
    }
    if (++this.fast < 8) return scale;
    this.fast = 0;
    return Math.min(goal, scale * 1.4);
  }
}
// A requestAnimationFrame callback means that the browser will accept work,
// not that the GPU finished the last frame. Never block waiting for the fence.
export function frameGate(gl: WebGL2RenderingContext) {
  let pending: WebGLSync | null = null;
  function dispose() {
    if (pending) gl.deleteSync(pending);
    pending = null;
  }
  return {
    available() {
      if (!pending) return true;
      if (gl.clientWaitSync(pending, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      dispose();
      return true;
    },
    submit() {
      pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
    dispose,
  };
}

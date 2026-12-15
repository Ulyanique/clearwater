export class RenderLoop {
  pending: number | null = null;
  private last: number | null = null;
  private elapsed = 0;
  frameSeconds = 0; // Unclamped visible time for the sky clock.
  constructor(
    private scheduler: Pick<
      Window,
      "requestAnimationFrame" | "cancelAnimationFrame"
    >,
    private ready: () => boolean,
    private render: (seconds: number, dt: number) => void,
    private canSubmit?: () => boolean,
  ) {}
  schedule() {
    if (this.pending === null && this.ready())
      this.pending = this.scheduler.requestAnimationFrame(this.tick);
  }
  pause() {
    if (this.pending !== null)
      this.scheduler.cancelAnimationFrame(this.pending);
    this.pending = null;
    this.last = null;
  }
  private tick = (now: number) => {
    this.pending = null;
    if (!this.ready()) return this.pause();
    if (this.canSubmit && !this.canSubmit()) return this.schedule();
    this.frameSeconds = Math.max(0, (now - (this.last ?? now)) / 1000);
    const dt = Math.min(0.05, this.frameSeconds);
    this.last = now;
    this.elapsed += dt;
    this.render(this.elapsed, dt);
    this.schedule();
  };
}
export class AdaptiveQuality {
  frames = 0;
  averageMs = 16;
  sample(dt: number, quality: number) {
    this.averageMs = this.averageMs * 0.95 + dt * 1000 * 0.05;
    if (++this.frames <= 90) return quality;
    let next = quality;
    if (this.averageMs > 21) next = Math.max(0.42, quality * 0.87);
    else if (this.averageMs < 14.5) next = Math.min(1, quality * 1.06);
    if (next !== quality) this.frames = 0;
    return next;
  }
}

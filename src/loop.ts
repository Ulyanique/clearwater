import { FramePacer } from "./performance/pacing";
export class RenderLoop {
  readonly pacer = new FramePacer();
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
    private fps = () => 0,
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
    if (!this.pacer.accept(now, this.last, this.fps())) return this.schedule();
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
  private stalls = 0;
  sample(dt: number, quality: number) {
    // Ignore a single compilation/resize spike. Repeated long GPU waits
    // must not require 90 more frames before Auto reacts.
    this.stalls = dt >= 0.08 ? this.stalls + 1 : 0;
    if (this.stalls >= 3) {
      this.stalls = 0;
      this.frames = 0;
      this.averageMs = 16;
      return Math.max(0.42, quality * 0.75);
    }
    this.averageMs = this.averageMs * 0.95 + Math.min(dt, 0.05) * 1000 * 0.05;
    if (++this.frames <= 90) return quality;
    let next = quality;
    if (this.averageMs > 21) next = Math.max(0.42, quality * 0.87);
    else if (this.averageMs < 14.5) next = Math.min(1, quality * 1.06);
    if (next !== quality) this.frames = 0;
    return next;
  }
}

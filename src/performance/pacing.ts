export function fpsLimit(value: string | null) {
  const fps = Number(value);
  return [30, 60, 90, 120].includes(fps) ? fps : 0;
}
// Keep fractional deadlines on displays whose refresh isn't a multiple of
// the requested rate. Never queue catch-up frames after a long GPU wait.
export class FramePacer {
  private deadline = 0;
  private interval = 0;
  private availableAt: number | null = null;
  workSeconds = 0;
  accept(now: number, last: number | null, fps: number) {
    const interval = fps ? 1000 / fps : 0;
    if (last === null || interval !== this.interval) {
      this.deadline = now;
      this.interval = interval;
      this.availableAt = null;
    }
    this.availableAt ??= now;
    if (now + 0.5 < this.deadline) return false;
    this.workSeconds =
      last === null ? 0 : Math.max(0, this.availableAt - last) / 1000;
    this.availableAt = null;
    if (interval)
      this.deadline =
        (now - this.deadline >= interval ? now : this.deadline) + interval;
    return true;
  }
}
// Only used with the monitor enabled. Include pacing in observed cadence,
// but never let a hidden tab contaminate a new sample window.
export class FrameHistory {
  private values: number[] = [];
  private cursor = 0;
  add(seconds: number) {
    if (!seconds) {
      this.values.length = this.cursor = 0;
      return;
    }
    this.values[this.cursor] = seconds * 1000;
    this.cursor = (this.cursor + 1) % 120;
  }
  snapshot() {
    const sorted = this.values.slice().sort((a, b) => a - b);
    if (!sorted.length) return;
    const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1];
    return {
      samples: sorted.length,
      p50: percentile(0.5),
      p95: percentile(0.95),
      p99: percentile(0.99),
      max: sorted[sorted.length - 1],
    };
  }
  report() {
    const summary = this.snapshot();
    if (!summary) return "";
    return `P95 ${summary.p95.toFixed(1)} ms · max ${summary.max.toFixed(1)} ms\n`;
  }
}

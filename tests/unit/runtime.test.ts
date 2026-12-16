import { it, expect, vi } from "vitest";
import {
  RenderLoop,
  AdaptiveQuality,
  projectDrop,
  cameraBasis,
  bindInput,
} from "../../src";
it("guards duplicate requests, caps jumps and excludes paused time", () => {
  let ready = false;
  let tick: FrameRequestCallback;
  const scheduler = {
    requestAnimationFrame: vi.fn((cb: FrameRequestCallback) => {
      tick = cb;
      return 0;
    }),
    cancelAnimationFrame: vi.fn(),
  };
  const draw = vi.fn();
  const loop = new RenderLoop(scheduler, () => ready, draw);
  loop.schedule();
  expect(loop.pending).toBeNull();
  ready = true;
  loop.schedule();
  loop.schedule();
  expect(scheduler.requestAnimationFrame).toHaveBeenCalledTimes(1);
  tick!(10);
  tick!(30);
  tick!(500);
  loop.pause();
  expect(scheduler.cancelAnimationFrame).toHaveBeenCalledWith(0);
  loop.schedule();
  tick!(900);
  ready = false;
  tick!(920);
  expect(draw.mock.calls).toEqual([
    [0, 0],
    [0.02, 0.02],
    [0.07, 0.05],
    [0.07, 0],
  ]);
  expect(loop.pending).toBeNull();
});
it.each([
  [0.04, 0.8, 0.696],
  [0.04, 0.43, 0.42],
  [0.01, 0.8, 0.848],
  [0.01, 0.99, 1],
  [0.016, 0.8, 0.8],
])("adapts after warmup %s %s", (dt, q, next) => {
  const a = new AdaptiveQuality();
  for (let i = 0; i < 90; i++) expect(a.sample(dt, q)).toBe(q);
  expect(a.sample(dt, q)).toBeCloseTo(next);
  expect(a.frames).toBe(next === q ? 91 : 0);
});
const camera = () => ({ yaw: 0, pitch: -Math.PI / 4, h: 1, vy: 0, vp: 0 });
it("projects onto the water and rejects horizon, invalid and out-of-grid taps", () => {
  const project = (x: number, y: number) =>
    projectDrop(
      x,
      y,
      cameraBasis(camera(), 0, true),
      Math.PI / 2,
      1,
      [0, -1],
      2,
    );
  expect(project(0, 0)?.[1]).toBeCloseTo(0.5);
  expect(project(0, 0)?.[0]).toBe(0.5);
  for (const [x, y] of [
    [0, 1],
    [NaN, 0],
    [1, 0],
    [-1, 0],
    [0, 0.8],
    [0, -0.99],
  ])
    expect(project(x, y)).toBeNull();
});
it("tracks only the captured pointer, handles cancellation and detaches listeners", () => {
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 100,
    clientHeight: 200,
    setPointerCapture: vi.fn(),
  });
  const tap = vi.fn(),
    cam = camera();
  const input = bindInput(
    canvas as unknown as HTMLCanvasElement,
    cam,
    tap,
    vi.fn(),
  );
  const emit = (type: string, id = 1, x = 0) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: 0 }),
    );
  emit("pointerdown");
  emit("pointerdown", 2);
  emit("pointermove", 2, 50);
  emit("pointerup", 2);
  emit("pointercancel", 2);
  expect(input.dragging).toBe(true);
  expect(cam.yaw).toBe(0);
  emit("pointermove", 1, 20);
  expect(cam.yaw).toBeCloseTo(-0.24);
  emit("pointerup", 1, 20);
  expect(tap).not.toHaveBeenCalled();
  emit("pointerdown");
  emit("pointerup");
  expect(tap).toHaveBeenCalledOnce();
  emit("pointerdown");
  emit("lostpointercapture");
  expect(input.dragging).toBe(false);
  input.dispose();
  emit("pointerdown");
  expect(input.dragging).toBe(false);
});
import { shiftWindow, TEXEL, RN } from "../../src/simulation/rippleWindow";
it("quantizes signed camera motion without drift", () => {
  const center = [0, 0];
  const view = {
    pos: [0.49 * TEXEL, 1, -0.51 * TEXEL],
    f: [0, -1, 0] as [number, number, number],
  };
  expect(shiftWindow(center, view)).toEqual([0, -1 / RN]);
  expect(center).toEqual([0, -TEXEL]);
  expect(shiftWindow(center, view)).toEqual([0, 0]);
});
it("bounds the simulation offset when looking at the horizon", () => {
  const center = [0, 0];
  shiftWindow(center, { pos: [0, 1, 0], f: [0, 0, -1] });
  expect(Math.abs(center[1] + 4.5)).toBeLessThan(TEXEL / 2);
});
it("locks a ripple gesture without rotating or emitting a second tap", () => {
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn(),
  });
  const cam = camera(),
    tap = vi.fn();
  const input = bindInput(
    canvas as unknown as HTMLCanvasElement,
    cam,
    tap,
    vi.fn(),
    () => true,
  );
  for (const [i, type] of ["pointerdown", "pointermove", "pointerup"].entries())
    canvas.dispatchEvent(
      Object.assign(new Event(type), { clientX: i, clientY: 42, pointerId: 1 }),
    );
  expect(tap.mock.calls).toEqual([
    [0, 42, "start"],
    [1, 42, "move"],
  ]);
  expect(cam.yaw).toBe(0);
  input.dispose();
});
it("picks the underside only when facing the interface", () => {
  const c = { ...camera(), h: -0.5, pitch: Math.PI / 4 };
  const b = cameraBasis(c, 0, true);
  const center = [0, 0];
  shiftWindow(center, b);
  expect(center[1]).toBeLessThan(0);
  expect(projectDrop(0, 0, b, 1, 1, center, 7)).not.toBeNull();
  expect(
    projectDrop(
      0,
      0,
      cameraBasis({ ...c, pitch: -1 }, 0, true),
      1,
      1,
      center,
      7,
    ),
  ).toBeNull();
});
it("backs off on sustained GPU waits but not a single shader compilation", () => {
  const a = new AdaptiveQuality();
  for (const t of [1, 0.016, 0.1, 0.1]) expect(a.sample(t, 0.8)).toBe(0.8);
  expect(a.sample(0.1, 0.8)).toBeCloseTo(0.6);
  expect(a.frames).toBe(0);
});
import {
  FrameHistory,
  FramePacer,
  fpsLimit,
} from "../../src/performance/pacing";
it("paces 30 fps while measuring readiness independently of the intentional wait", () => {
  const p = new FramePacer();
  expect(p.accept(0, null, 30)).toBe(true);
  expect(p.accept(16, 0, 30)).toBe(false);
  expect(p.accept(33, 0, 30)).toBe(true);
  expect(p.workSeconds).toBe(0.016);
  expect(p.accept(500, 33, 30)).toBe(true);
  expect(p.workSeconds).toBe(0.467);
  expect(p.accept(516, 500, 30)).toBe(false);
  expect(p.accept(517, 500, 0)).toBe(true);
  expect(p.accept(800, null, 60)).toBe(true);
  expect(p.workSeconds).toBe(0);
});
it("maintains 60 fps over 144 Hz without accumulating drift", () => {
  const p = new FramePacer();
  let last: number | null = null,
    count = 0;
  for (let i = 0; i < 1440; i++) {
    const now = (i * 1000) / 144;
    if (p.accept(now, last, 60)) {
      last = now;
      count++;
    }
  }
  expect(count).toBe(600);
  expect(fpsLimit("90")).toBe(90);
  expect(fpsLimit("-2")).toBe(0);
});
it("reports rolling tail latency and excludes paused intervals", () => {
  const h = new FrameHistory();
  h.add(2);
  for (let i = 0; i < 119; i++) h.add(0.016);
  h.add(0.09);
  expect(h.report()).toContain("P95 16.0 ms · max 90.0 ms");
  h.add(0);
  expect(h.report()).toBe("");
});

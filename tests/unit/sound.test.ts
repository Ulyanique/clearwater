// @vitest-environment jsdom
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { bindSound } from "../../src/ui/sound";
import markup from "../../src/ui/controls.html?raw";
const param = () => ({
  value: 0,
  setTargetAtTime: vi.fn(),
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
});
const node = () => ({
  gain: param(),
  frequency: param(),
  connect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
});
class Context {
  sampleRate = 100;
  currentTime = 0;
  destination = {};
  createGain = vi.fn(node);
  createBufferSource = vi.fn(node);
  createBiquadFilter = vi.fn(node);
  createOscillator = vi.fn(node);
  createBuffer = () => ({ getChannelData: () => new Float32Array(500) });
  resume = vi.fn(async () => {});
  suspend = vi.fn(async () => {});
  close = vi.fn();
}
let ctx: Context,
  button: HTMLInputElement,
  controller: AbortController,
  sound: ReturnType<typeof bindSound>;
const frame = { gust: 0.5, rain: 0.8, flash: 1, drop: 1, waves: 0.8, speed: 1 };
beforeEach(() => {
  document.body.innerHTML = markup;
  ctx = new Context();
  vi.stubGlobal(
    "AudioContext",
    class {
      constructor() {
        return ctx;
      }
    },
  );
  button = document.querySelector("#audio-enabled")!;
  controller = new AbortController();
  sound = bindSound(document.body, controller.signal);
});
afterEach(() => {
  controller.abort();
  sound.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("starts only by consent, mixes channels, throttles drops and delays one rumble per flash", () => {
  sound.frame(frame);
  expect(ctx.createGain).not.toHaveBeenCalled();
  button.click();
  expect(ctx.resume).toHaveBeenCalledOnce();
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(3);
  const master = document.querySelector<HTMLInputElement>("#audio-master")!;
  master.value = "0";
  master.dispatchEvent(new Event("input"));
  expect(
    ctx.createGain.mock.results[0].value.gain.setTargetAtTime,
  ).toHaveBeenLastCalledWith(0, 0, 0.025);
  sound.frame(frame);
  sound.frame(frame);
  expect(ctx.createOscillator).toHaveBeenCalledOnce();
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(4);
  expect(
    ctx.createBufferSource.mock.results[3].value.start,
  ).toHaveBeenCalledWith(1.8, 0, 4);
  ctx.currentTime = 1;
  sound.frame({ ...frame, flash: 0, drop: 0 });
  sound.frame(frame);
  expect(ctx.createOscillator).toHaveBeenCalledTimes(2);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(5);
  button.click();
  expect(ctx.close).toHaveBeenCalledOnce();
  sound.frame(frame);
  expect(ctx.createOscillator).toHaveBeenCalledTimes(2);
});
it("suspends while hidden and ignores stale resume errors", async () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  button.click();
  expect(ctx.suspend).toHaveBeenCalledOnce();
  hidden.mockReturnValue(false);
  ctx.resume.mockRejectedValueOnce(Error());
  document.dispatchEvent(new Event("visibilitychange"));
  button.click();
  await Promise.resolve();
  expect(document.querySelector("#audio-status")?.textContent).toBe("");
});
it.each(["missing", "blocked"])("recovers from %s audio", async (reason) => {
  if (reason === "missing") vi.stubGlobal("AudioContext", undefined);
  else ctx.resume.mockRejectedValueOnce(Error());
  button.click();
  await vi.waitFor(() => expect(button.checked).toBe(false));
  expect(document.querySelector("#audio-status")?.textContent).toContain(
    "unavailable",
  );
});
it("muffles the entire mix below the surface and restores it on ascent", () => {
  button.click();
  const cutoff =
    ctx.createBiquadFilter.mock.results[0].value.frequency.setTargetAtTime;
  sound.frame({ ...frame, immersion: 1 });
  expect(cutoff).toHaveBeenLastCalledWith(800, 0, 0.08);
  sound.frame(frame);
  expect(cutoff).toHaveBeenLastCalledWith(20000, 0, 0.08);
});

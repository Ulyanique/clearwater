// @vitest-environment jsdom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { mountUI } from "../../src/ui";
import { bindCinema } from "../../src/ui/cinema";
import markup from "../../src/ui/controls.html?raw";
let ui: ReturnType<typeof mountUI>, controller: AbortController;
const cam = { yaw: 0, pitch: -0.72, h: 1.55, vp: 0, vy: 0 };
let cinema: ReturnType<typeof bindCinema>;
function frame(dt: number, drag = false) {
  return cinema.frame(dt, ui.state, drag, ui.daylight);
}
const input = (id: string) => document.getElementById(id) as HTMLInputElement;
function motion(value: string) {
  input("motion").value = value;
  input("motion").dispatchEvent(new Event("change"));
}
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = markup;
  controller = new AbortController();
  ui = mountUI(true, false);
  Object.assign(cam, { yaw: 0, pitch: -0.72, h: 1.55 });
  cinema = bindCinema(ui.panel, cam, controller.signal);
  frame(0);
});
afterEach(() => {
  controller.abort();
  ui.dispose();
  vi.useRealTimers();
});
it("frames the surface, interrupts motion and resets the projection", () => {
  document.querySelector<HTMLButtonElement>("[data-shot=surface]")!.click();
  frame(3);
  expect(cam.h).toBeCloseTo(0.38);
  cinema.interrupt();
  cinema.interrupt();
  motion("pan");
  frame(1, true);
  expect(cam.yaw).toBe(0);
  frame(1);
  expect(cam.yaw).toBeCloseTo(0.055);
  cinema.interrupt();
  input("fov").value = "90";
  input("fov").dispatchEvent(new Event("input"));
  expect(frame(1).fov).toBeCloseTo(Math.PI / 2);
  document.querySelector("form")!.reset();
  expect(frame(3).fov).toBeCloseTo((64 * Math.PI) / 180);
  expect(cam.h).toBeCloseTo(1.55);
});
it("cycles sky and weather without mutating manual settings", () => {
  motion("ambient");
  expect(frame(0.2).sky?.moon).toBe(false);
  expect(frame(29.8).state.weather.rain).toBeCloseTo(58);
  expect(frame(60).sky?.moon).toBe(true);
  expect(ui.state.weather.rain).toBe(0);
  motion("manual");
  frame(0.8);
  expect(frame(2).sky).toBeNull();
});
it("eases presets over two seconds", () => {
  document.querySelector<HTMLButtonElement>("[data-preset=lagoon]")!.click();
  expect(frame(1).state.density).toBeCloseTo(0.86);
  expect(frame(1).state.density).toBe(0.72);
});
it("never hides an open panel and wakes on activity", () => {
  input("idle").click();
  vi.advanceTimersByTime(4001);
  expect(document.body.classList.contains("idle")).toBe(true);
  ui.panel.open = true;
  window.dispatchEvent(new Event("pointermove"));
  vi.advanceTimersByTime(5000);
  expect(document.body.classList.contains("idle")).toBe(false);
});
it("glides in world space, pauses for drawing and resets position", () => {
  motion("glide");
  input("drawRipples").click();
  const offset = frame(0.2).offset;
  expect(offset.z).toBeLessThan(0);
  expect(frame(0.2, true).offset).toEqual(offset);
  document.querySelector("form")!.reset();
  expect(frame(0.1).offset).toEqual({ x: 0, z: 0 });
});
it("moves relative to yaw without stealing controls or drifting on blur", () => {
  const press = (code: string) =>
    new KeyboardEvent("keydown", { code, bubbles: true });
  input("fov").dispatchEvent(press("KeyW"));
  window.dispatchEvent(press("KeyR"));
  expect(frame(0.1).offset.z).toBe(0);
  cam.yaw = Math.PI / 2;
  window.dispatchEvent(press("KeyW"));
  const offset = frame(0.2, true).offset;
  expect(offset.x).toBeGreaterThan(0);
  window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }));
  expect(frame(0.1).offset.x).toBeGreaterThan(offset.x);
  window.dispatchEvent(new Event("blur"));
  const stopped = frame(0.1).offset;
  expect(frame(0.1).offset).toEqual(stopped);
});
it("dives with a single burst, changes height manually and ascends", () => {
  document.querySelector<HTMLButtonElement>("[data-shot=snell]")!.click();
  expect(frame(2).burst).toBe(1);
  expect(cam.pitch).toBeGreaterThan(1.5);
  expect(frame(2).burst).toBe(0);
  expect(input("fov").value).toBe("112");
  const altitude = input("altitude");
  altitude.value = "-20";
  altitude.dispatchEvent(new Event("input"));
  expect(cam.h).toBe(-0.2);
  window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
  frame(0.2);
  frame(0.2);
  expect(cam.h).toBeCloseTo(0.2);
  window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
  document.querySelector<HTMLButtonElement>("[data-shot=classic]")!.click();
  frame(3);
  expect(input("fov").value).toBe("64");
});
it("applies valid underwater preview parameters without a fake entry", () => {
  controller.abort();
  controller = new AbortController();
  cinema = bindCinema(
    ui.panel,
    cam,
    controller.signal,
    new URLSearchParams("height=-.45&fov=108"),
  );
  expect(frame(0).burst).toBe(0);
  expect(cam.h).toBe(-0.45);
  expect(input("fov").value).toBe("108");
});
it("restores world coordinates and rejects invalid poses", async () => {
  const writeText = vi.fn();
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  input("copyJson").click();
  await Promise.resolve();
  const editor = input("jsonText");
  expect(writeText).toHaveBeenCalledWith(editor.value);
  const data = JSON.parse(editor.value);
  const load = () => {
    editor.value = JSON.stringify(data);
    input("pasteJson").click();
  };
  data.pose = { x: 3, z: 6, yaw: 1, pitch: 0.3 };
  load();
  expect(frame(0).offset).toEqual({ x: 3, z: 6 });
  expect(cam.yaw).toBe(1);
  data.pose.pitch = 10;
  data.pose.yaw = 2;
  load();
  expect(cam.yaw).toBe(1);
  data.version = 99;
  load();
  expect(input("notice").textContent).toContain("Invalid");
  Reflect.deleteProperty(navigator, "clipboard");
});

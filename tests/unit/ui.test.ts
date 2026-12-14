// @vitest-environment jsdom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { mountUI } from "../../src/ui";
import markup from "../../src/ui/controls.html?raw";
let ui: ReturnType<typeof mountUI>;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = markup;
  ui = mountUI(false, true);
  ui.showPanel();
});
afterEach(() => {
  ui.dispose();
  vi.useRealTimers();
});
it.each([
  ["density", "150", "150%"],
  ["exposure", "120", "120%"],
  ["elevation", "50", "50°"],
  ["azimuth", "-60", "-60°"],
])("updates %s and resets", (key, value, display) => {
  const original = ui.state;
  const input = document.getElementById(key) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  expect(ui.state).not.toEqual(original);
  expect(input.getAttribute("aria-valuetext")).toBe(display);
  expect(input.previousElementSibling?.textContent).toBe(display);
  input.form!.reset();
  expect(ui.state).toEqual(original);
});
it("dismisses the hint and returns focus to summary", () => {
  const panel = document.querySelector("details")!;
  panel.open = true;
  panel.dispatchEvent(new Event("toggle"));
  expect(document.querySelector("#hint")?.classList.contains("off")).toBe(true);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  expect(panel.open).toBe(false);
  expect(document.activeElement).toBe(document.querySelector("summary"));
  panel.dispatchEvent(new Event("toggle"));
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
});
it("times out hints and reports stats and errors as text", () => {
  vi.advanceTimersByTime(6000);
  expect(document.querySelector("#hint")?.className).toBe("off");
  ui.stats(20, 320, 240, 0.8);
  expect(document.querySelector("#dbg")?.textContent).toBe(
    "50 fps · 320×240 · q 0.80",
  );
  window.dispatchEvent(
    new ErrorEvent("error", {
      message: "<svg>",
      filename: "file:///scene.js",
      lineno: 7,
    }),
  );
  window.dispatchEvent(new ErrorEvent("error", { message: "lost" }));
  expect(document.querySelector("#err")?.textContent).toBe(
    "<svg>\n  @ scene.js:7\nlost\n",
  );
  ui.hidePanel();
  expect(document.querySelector("details")?.hidden).toBe(true);
});
it("detaches listeners and cancels timeout", () => {
  ui.dispose();
  vi.advanceTimersByTime(6000);
  expect(document.querySelector("#hint")?.className).toBe("");
  window.dispatchEvent(new ErrorEvent("error", { message: "late" }));
  expect(document.getElementById("err")?.hidden).toBe(true);
  ui = mountUI(true, false);
  ui.showPanel();
  ui.stats(16, 1, 1, 1);
  expect(document.querySelector("#dbg")?.textContent).toBe("");
  expect(document.querySelector("details")?.hidden).toBe(true);
});

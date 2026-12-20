// @vitest-environment jsdom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { mountUI } from "../../src/ui";
import markup from "../../src/ui/controls.html?raw";
let ui: ReturnType<typeof mountUI>;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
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
const get = (id: string) => document.getElementById(id)!;
it("switches groups, applies presets and hides the interface with H", () => {
  document.querySelector<HTMLButtonElement>('[aria-controls="light"]')!.click();
  expect(get("water").hidden).toBe(true);
  expect(get("light").hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('[data-preset="dawn"]')!.click();
  expect(ui.state.bloom).toBe(1.55);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
  expect(document.body.classList.contains("clean")).toBe(true);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
});
it("restores local settings but isolates fixed-time captures", () => {
  document.querySelector<HTMLButtonElement>('[data-preset="swell"]')!.click();
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.state.waves).toBe(1.45);
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(true, false);
  expect(ui.state.waves).toBe(1);
  document.querySelector("form")!.reset();
});
it("tolerates invalid storage and restricted writes", () => {
  ui.dispose();
  localStorage.setItem("clearwater.scene.v1", "{");
  ui = mountUI(false, false, new URLSearchParams("quality=bad"));
  const blocked = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw Error();
    });
  document.querySelector<HTMLButtonElement>('[data-preset="lagoon"]')!.click();
  blocked.mockRestore();
  expect(ui.state.tint).toBe(0.75);
});
it("exports JSON and captures exactly one frame", () => {
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  get("save").click();
  expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
    "clearwater.json",
  );
  const canvas = document.createElement("canvas");
  canvas.toDataURL = vi.fn(() => "data:image/png,");
  get("capture").click();
  ui.capture(canvas);
  ui.capture(canvas);
  expect(canvas.toDataURL).toHaveBeenCalledOnce();
  expect((click.mock.contexts[1] as HTMLAnchorElement).download).toBe(
    "clearwater.png",
  );
  click.mockRestore();
});
it("validates imported values before mutating the scene", async () => {
  const file = get("file") as HTMLInputElement;
  get("load").click();
  file.dispatchEvent(new Event("change"));
  document.querySelector("form")!.reset();
  const data = JSON.parse(localStorage.getItem("clearwater.scene.v1")!);
  async function load(values: unknown, size = 128) {
    Object.defineProperty(file, "files", {
      configurable: true,
      value: [{ size, text: async () => JSON.stringify(values) }],
    });
    file.dispatchEvent(new Event("change"));
    await Promise.resolve();
  }
  await load({ ...data, tint: 55 });
  expect(ui.state.tint).toBe(0.55);
  for (const invalid of [{}, { ...data, tint: -1 }, { ...data, tint: 101 }]) {
    await load(invalid);
    expect(ui.state.tint).toBe(0.55);
    expect(get("notice").textContent).toContain("Invalid");
  }
  await load(data, 10000);
  expect(ui.state.tint).toBe(0.55);
  const late = load(data);
  ui.dispose();
  await late;
  expect(ui.state.tint).toBe(0.55);
});
it("handles fullscreen restrictions and exit", () => {
  get("expand").click();
  expect(get("notice").textContent).toContain("unavailable");
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    value: document.body,
  });
  document.exitFullscreen = vi.fn(async () => {});
  get("expand").click();
  expect(document.exitFullscreen).toHaveBeenCalledOnce();
  Reflect.deleteProperty(document, "fullscreenElement");
});
it("applies custom display preferences independently of scene presets", () => {
  ui.dispose();
  const query = new URLSearchParams();
  ui = mountUI(false, false, query);
  const quality = get("quality") as HTMLSelectElement;
  quality.value = "custom";
  quality.dispatchEvent(new Event("input"));
  expect(get("scaleRow").hidden).toBe(false);
  get("monitor").click();
  get("apply").click();
  expect(query.has("debug")).toBe(true);
  expect(query.get("scale")).toBe("0.85");
  quality.value = "low";
  quality.dispatchEvent(new Event("input"));
  get("monitor").click();
  get("apply").click();
  expect(query.has("noglare")).toBe(true);
  expect(query.has("debug")).toBe(false);
});
it("switches between manual light and the animated sky and wraps at midnight", () => {
  const input = (key: string) => get(key) as HTMLInputElement;
  expect(ui.daylight(0)).toBeNull();
  input("autoCycle").click();
  expect(input("clockMode").checked).toBe(true);
  expect(input("elevation").disabled).toBe(true);
  expect(input("duration").disabled).toBe(false);
  ui.daylight(0.001);
  expect(ui.daylight(60)?.moon).toBe(true);
  expect(input("minutes").value).toBe("0");
  input("clockMode").click();
  expect(input("autoCycle").checked).toBe(false);
  document.querySelector<HTMLButtonElement>('[data-hour="17.5"]')!.click();
  expect(input("minutes").getAttribute("aria-valuetext")).toBe("17:30");
  input("clouds").value = "65";
  input("clouds").dispatchEvent(new Event("input", { bubbles: true }));
  expect(ui.state.clouds).toBe(0.65);
  document.querySelector("form")!.reset();
  expect(ui.daylight(0)).toBeNull();
  expect(ui.state.clouds).toBe(0);
});
it("resolves fixed sky parameters without overwriting user preferences", () => {
  ui.dispose();
  ui = mountUI(true, false, new URLSearchParams("hour=0"));
  expect(ui.daylight(0)?.moon).toBe(true);
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(true, false, new URLSearchParams("clouds=35"));
  expect(ui.state.clouds).toBe(0.35);
  expect(ui.daylight(0)).toBeNull();
  expect(localStorage.length).toBe(0);
});
it("restores the running sky clock and accepts pre-sky saves", () => {
  get("autoCycle").click();
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.daylight(60)?.moon).toBe(true);
  const old = JSON.parse(localStorage.getItem("clearwater.scene.v1")!);
  delete old.sky;
  delete old.weather;
  delete old.draw;
  delete old.leaves;
  delete old.particles;
  delete old.grass;
  delete old.boulders;
  delete old.shore;
  delete old.vegetation;
  delete old.seabed;
  delete old.rays;
  delete old.bubbles;
  old.density = 120;
  localStorage.setItem("clearwater.scene.v1", JSON.stringify(old));
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.daylight(0)).toBeNull();
  expect(ui.state.density).toBe(1.2);
});
it("sets weather, customizes rain and resets", () => {
  const select = get("weatherPreset") as HTMLSelectElement;
  select.value = "storm";
  select.dispatchEvent(new Event("input", { bubbles: true }));
  expect(ui.state.weather.rain).toBe(98);
  expect(ui.state.clouds).toBe(1);
  get("lightning").click();
  expect(select.value).toBe("custom");
  expect(ui.state.weather.lightning).toBe(true);
  document.querySelector("form")!.reset();
  expect(ui.state.weather.rain).toBe(0);
});
it.each(["storm", "unknown"])(
  "loads fixed weather %s with explicit clouds",
  (preset) => {
    ui.dispose();
    ui = mountUI(
      true,
      false,
      new URLSearchParams("weather=" + preset + "&clouds=24"),
    );
    expect(ui.state.weather.wind).toBe(preset === "storm" ? 90 : 0);
    expect(ui.state.clouds).toBe(0.24);
  },
);
it("saves and resets water effects", () => {
  ui.dispose();
  ui = mountUI(false, false, new URLSearchParams("leaves=65"));
  get("drawRipples").click();
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.state).toMatchObject({ draw: true, leaves: 0.65 });
  document.querySelector("form")!.reset();
  expect(ui.state).toMatchObject({ draw: false, leaves: 0 });
});
it.each([
  { leaves: 101 },
  { grass: -1 },
  { boulders: 101 },
  { shore: 101 },
  { vegetation: -1 },
  { seabed: "invalid" },
  { draw: 1 },
  { rays: 101 },
  { particles: null },
  { bubbles: -1 },
])(
  "rejects invalid water settings %o before applying saved settings",
  (invalid) => {
    get("drawRipples").click();
    const key = "clearwater.scene.v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    Object.assign(saved, invalid);
    localStorage.setItem(key, JSON.stringify(saved));
    ui.dispose();
    document.body.innerHTML = markup;
    ui = mountUI(false, false);
    expect(ui.state.draw).toBe(false);
  },
);
it("restores underwater controls and resets to the original suspended particles", () => {
  ui.dispose();
  ui = mountUI(
    false,
    false,
    new URLSearchParams("bubbles=75&particles=185&rays=35"),
  );
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.state).toMatchObject({
    bubbles: 0.75,
    particles: 1.85,
    rays: 0.35,
  });
  document.querySelector("form")!.reset();
  expect(ui.state).toMatchObject({ bubbles: 0, particles: 1, rays: 0 });
});
it("ignores invalid effect parameters independently", () => {
  ui.dispose();
  ui = mountUI(
    true,
    false,
    new URLSearchParams("bubbles=-1&particles=201&rays=0.3&leaves=12"),
  );
  expect(ui.state).toMatchObject({
    bubbles: 0,
    particles: 1,
    rays: 0,
    leaves: 0.12,
  });
});
it("persists seabed choices and resets to coastal mix", () => {
  ui.dispose();
  ui = mountUI(false, false, new URLSearchParams("bed=sand"));
  expect(ui.state.seabed).toBe("sand");
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false, new URLSearchParams("bed=unknown"));
  expect(ui.state.seabed).toBe("sand");
  document.querySelector("form")!.reset();
  expect(ui.state.seabed).toBe("mixed");
});
it("persists outcrop height and seagrass independently of the seabed", () => {
  ui.dispose();
  ui = mountUI(
    false,
    false,
    new URLSearchParams("bed=river&boulders=100&grass=65"),
  );
  expect(ui.state).toMatchObject({ seabed: "river", boulders: 1, grass: 0.65 });
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.state).toMatchObject({ seabed: "river", boulders: 1, grass: 0.65 });
  document.querySelector("form")!.reset();
  expect(ui.state).toMatchObject({ boulders: 0, grass: 0 });
});
it("restores shoreline proximity and resets to open water", () => {
  ui.dispose();
  ui = mountUI(false, false, new URLSearchParams("shore=85"));
  expect(ui.state.shore).toBe(0.85);
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.state.shore).toBe(0.85);
  document.querySelector("form")!.reset();
  expect(ui.state.shore).toBe(0);
});
it("keeps coastal vegetation separate from underwater grass and accepts a bare shore", () => {
  ui.dispose();
  ui = mountUI(
    false,
    false,
    new URLSearchParams("shore=90&vegetation=0&grass=41"),
  );
  expect(ui.state.vegetation).toBe(0);
  ui.dispose();
  document.body.innerHTML = markup;
  ui = mountUI(false, false);
  expect(ui.state).toMatchObject({ shore: 0.9, vegetation: 0, grass: 0.41 });
  document.querySelector("form")!.reset();
  expect(ui.state.vegetation).toBe(0.72);
});
it("binds Lagoon presets by name and supplies plain numeric uniforms even if controls move", () => {
  ui.dispose();
  const panel = get("optics");
  panel.prepend(get("Reef").parentElement!);
  ui = mountUI(false, false);
  get("deepBlue").click();
  expect(ui.optics.find((x) => x.name === "uMirror")?.value).toBe(1.5);
  expect(ui.optics.find((x) => x.name === "uReef")?.value).toBe(0);
  expect(structuredClone(ui.optics)).toEqual(ui.optics);
});
it("round trips configuration and rejects invalid settings before changing the scene", async () => {
  get("pasteJson").click();
  const editor = get("jsonText") as HTMLTextAreaElement;
  get("copyJson").click();
  const data = JSON.parse(editor.value);
  data.settings.Mirror = 134;
  data.scene.density = 120;
  const load = () => {
    editor.value = JSON.stringify(data);
    get("pasteJson").click();
  };
  load();
  expect((get("Mirror") as HTMLInputElement).value).toBe("134");
  expect((get("density") as HTMLInputElement).value).toBe("120");
  data.scene.density = 40;
  data.settings.Mirror = 999;
  load();
  expect((get("density") as HTMLInputElement).value).toBe("120");
  expect(get("notice").textContent).toContain("Invalid");
  editor.dispatchEvent(
    new KeyboardEvent("keydown", { key: "h", bubbles: true }),
  );
  editor.dispatchEvent(new Event("input", { bubbles: true }));
});
it("keeps session controls out of scene persistence and commits an import once", () => {
  const writes = vi.spyOn(Storage.prototype, "setItem");
  try {
    const before = ui.state;
    for (const id of ["Mirror", "fov", "audio-master", "scale"]) {
      const field = get(id) as HTMLInputElement;
      for (let i = 0; i < 25; i++) {
        field.value = String(50 + i);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    expect(ui.state).toBe(before);
    expect(writes).not.toHaveBeenCalled();
    get("copyJson").click();
    get("pasteJson").click();
    expect(writes).toHaveBeenCalledTimes(1);
  } finally {
    writes.mockRestore();
  }
});
it("normalizes invalid caustics URL values for JSON round trips", () => {
  ui.dispose();
  ui = mountUI(false, false, new URLSearchParams("caustics=unknown"));
  get("copyJson").click();
  get("pasteJson").click();
  expect(get("notice").textContent).toContain("Loaded");
});
it("isolates performance samples across cap, visibility, size and disposal", async () => {
  const { diagnostics } = await import("../../src/ui/diagnostics");
  const controller = new AbortController();
  let cap = 60;
  const monitor = diagnostics(controller.signal, "Worker", () => cap);
  const canvas = document.createElement("canvas");
  const button = get("copyPerformance") as HTMLButtonElement;
  const frame = () => {
    vi.advanceTimersByTime(17);
    monitor.present(canvas);
  };
  frame();
  frame();
  button.click();
  const text = get("performanceText") as HTMLTextAreaElement;
  expect(JSON.parse(text.value).presentationMs).toEqual({
    samples: 1,
    p50: 17,
    p95: 17,
    p99: 17,
    max: 17,
  });
  text.dispatchEvent(new KeyboardEvent("keydown", { key: "h", bubbles: true }));
  cap = 30;
  frame();
  expect(button.disabled).toBe(true);
  frame();
  canvas.width++;
  frame();
  expect(button.disabled).toBe(true);
  frame();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(button.disabled).toBe(true);
  frame();
  frame();
  controller.abort();
  expect(button.disabled).toBe(true);
});

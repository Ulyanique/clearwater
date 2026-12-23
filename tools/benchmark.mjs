import { chromium } from "@playwright/test";
import bundled from "@sparticuz/chromium";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { build } from "./build.mjs";
const scenes = {
  sand: "",
  rocks: "&boulders=95",
  hybrid: "&boulders=95&hybrid",
  cloudy: "&clouds=80",
  rocksAway: "&boulders=95&yaw=3.14159265",
  hybridAway: "&boulders=95&hybrid&yaw=3.14159265",
  rocksEdit: "&boulders=95&editRocks",
  beach: "&shore=80&vegetation=0",
  plants: "&shore=80&vegetation=95",
  rgb: "&caustics=rgb",
  frozenRGB: "&caustics=rgb",
  dive: "&height=-0.6",
  lagoon: "&lagoon",
  reef: "&lagoon&reef=90",
};
const cases =
  process.argv.length > 2 ? process.argv.slice(2) : Object.keys(scenes);
const samples = Number(process.env.SAMPLES ?? 3);
if (
  !Number.isInteger(samples) ||
  samples < 3 ||
  samples > 120 ||
  cases.some((k) => !Object.hasOwn(scenes, k))
)
  throw Error("Expected SAMPLES=3..120 and scenes: " + Object.keys(scenes));
const html = build(true);
// Hook existing pass boundaries in a temporary response only. Fail closed on bundle changes.
const marker = "if (!sampling) return;";
if (html.split(marker).length !== 3)
  throw Error("Profiler instrumentation point changed");
const paused = html.replaceAll(marker, "window.markPass(gl,name);return;");
const clock = "(options.time ?? waveTime) * 0.9";
if (paused.split(clock).length !== 3) throw Error("FFT clock changed");
// Advance the spectrum only, leaving camera, sun and all other inputs fixed.
const moving = paused.replaceAll(
  clock,
  "(options.time + window.benchmarkRows.length / 60) * 0.9",
);
function instrument() {
  const rows = [];
  window.benchmarkRows = rows;
  let current, last, pass;
  function wait(gl) {
    const fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)
      throw Error("WebGL error during benchmark");
  }
  window.markPass = (gl, name) => {
    wait(gl);
    const now = performance.now();
    current[pass] = (current[pass] ?? 0) + now - last;
    last = now;
    pass = name;
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) =>
    raf((t) => {
      const previous = window.__frames;
      current = {};
      pass = "setup";
      if (location.search.includes("&editRocks")) {
        const slider = document.getElementById("boulders");
        slider.value = String(95 - (rows.length % 20));
        slider.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const start = (last = performance.now());
      fn(t);
      if (window.__frames > previous) {
        window.markPass(
          document.querySelector("#c").getContext("webgl2"),
          "end",
        );
        rows.push({ ...current, total: last - start });
      }
    });
}
function median(values) {
  values.sort((a, b) => a - b);
  const i = Math.floor(values.length / 2);
  return (values[i] + values[values.length - 1 - i]) / 2;
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || (await bundled.executablePath()),
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const report = {
  browser: browser.version(),
  backend: "SwiftShader, serialized readPixels, ms",
  sha256: createHash("sha256").update(html).digest("hex"),
  samples,
  results: {},
};
try {
  for (const key of cases) {
    const page = await browser.newPage({
      viewport: { width: 480, height: 270 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "warning" && m.text().includes("Shader unavailable"))
        errors.push(m.text());
    });
    const waveStepSeconds = key === "frozenRGB" ? 0 : 1 / 60;
    const body = waveStepSeconds ? moving : paused;
    await page.route("https://bench.invalid/**", (route) =>
      route.fulfill({ body, contentType: "text/html" }),
    );
    await page.addInitScript(instrument);
    const query = `?t=5&frames=${samples + 1}&debug&quality=low&bed=sand&pitch=-0.7${scenes[key]}`;
    await page.goto("https://bench.invalid/" + query);
    await page.waitForFunction(
      (n) =>
        window.benchmarkRows.length >= n ||
        !document.querySelector("#err").hidden,
      samples + 1,
      { polling: 200, timeout: 90000 + samples * 30000 },
    );
    const { rows, shader, error, width, height } = await page.evaluate(() => {
      const c = document.querySelector("#c");
      return {
        rows: window.benchmarkRows,
        shader: document.querySelector("#activeShader").textContent,
        error: document.querySelector("#err").textContent,
        width: c.width,
        height: c.height,
      };
    });
    if (
      errors.length ||
      error ||
      rows.length !== samples + 1 ||
      shader !== "Active: " + (query.includes("&lagoon") ? "lagoon" : "full") ||
      rows.some((r) => !("Water" in r && "Caustics" in r && "Composite" in r))
    )
      throw Error(JSON.stringify({ key, errors, error, shader, rows }));
    const [first, ...warm] = rows;
    const medians = Object.fromEntries(
      Object.keys(first).map((k) => [k, median(warm.map((r) => r[k] ?? 0))]),
    );
    report.results[key] = {
      waveStepSeconds,
      query,
      width,
      height,
      shader,
      first,
      warm,
      medians,
    };
    console.log(key, width, height, medians);
    await page.close();
  }
} finally {
  await browser.close();
}
report.comparisons = [];
for (const [base, variant, pass] of [
  ["rocks", "hybrid", "Water"],
  ["rocksAway", "hybridAway", "Water"],
  ["sand", "rocks", "Water"],
  ["sand", "cloudy", "Water"],
  ["sand", "beach", "Water"],
  ["beach", "plants", "Water"],
  ["sand", "rgb", "Caustics"],
  ["lagoon", "reef", "Water"],
]) {
  const a = report.results[base]?.medians,
    b = report.results[variant]?.medians;
  if (!a || !b) continue;
  report.comparisons.push({
    base,
    variant,
    pass,
    passDeltaMs: b[pass] - a[pass],
    passRatio: a[pass] ? b[pass] / a[pass] : null,
    totalDeltaMs: b.total - a.total,
  });
}
console.table(report.comparisons);
mkdirSync("test-results", { recursive: true });
writeFileSync("test-results/benchmark.json", JSON.stringify(report, null, 2));

import { test, expect, type Page } from "@playwright/test";
const url = new URL("../../index.html", import.meta.url).href;
async function installPixelCapture(page: Page, captureEvery = 1) {
  await page.addInitScript((stride: number) => {
    let frames = 0,
      id = 0,
      time = 1000;
    const captures: number[][] = [];
    const queue: Array<{ id: number; callback: FrameRequestCallback }> = [];
    const canceled = new Set<number>();
    Object.defineProperty(window, "__hybridCaptures", {
      value: captures,
      configurable: true,
    });
    window.requestAnimationFrame = (callback) => {
      const next = ++id;
      queue.push({ id: next, callback });
      return next;
    };
    window.cancelAnimationFrame = (value) => {
      canceled.add(value);
    };
    Object.defineProperty(window, "__stepFrame", {
      value: () => {
        while (queue.length) {
          const item = queue.shift()!;
          if (canceled.delete(item.id)) continue;
          item.callback(time);
          time += 100;
          return true;
        }
        return false;
      },
      configurable: true,
    });
    Object.defineProperty(window, "__frames", {
      configurable: true,
      get: () => frames,
      set: (value: number) => {
        frames = value;
        if (value > 0 && value % stride === 0) {
          const canvas = document.querySelector("canvas")!;
          const gl = canvas.getContext("webgl2")!;
          const pixels = new Uint8Array(
            gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
          );
          gl.readPixels(
            0,
            0,
            gl.drawingBufferWidth,
            gl.drawingBufferHeight,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixels,
          );
          captures.push(Array.from(pixels));
        }
      },
    });
  }, captureEvery);
}
async function advanceToFrame(page: Page, target: number) {
  for (let attempt = 0; attempt < 1200; attempt++) {
    const current = await page.evaluate(() => window.__frames ?? 0);
    if (current >= target) return;
    await page.evaluate(() =>
      (window as unknown as { __stepFrame: () => boolean }).__stepFrame(),
    );
    await page.waitForTimeout(5);
  }
  throw Error(
    `Timed out at frame ${await page.evaluate(() => window.__frames ?? 0)}; ${await page.locator("#err").textContent()}`,
  );
}
async function captureSequence(
  page: Page,
  query: string,
  frames: number,
  sweep = false,
  descend = false,
) {
  await page.goto(url + query);
  if (sweep) {
    await advanceToFrame(page, 2);
    const box = await page.locator("canvas").boundingBox();
    if (!box) throw Error("Canvas has no bounds");
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 110, { steps: 1 });
    await page.mouse.up();
    await advanceToFrame(page, 5);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 20, y - 90, { steps: 1 });
    await page.mouse.up();
  }
  if (descend) {
    await advanceToFrame(page, 2);
    await page.keyboard.down("q");
    await advanceToFrame(page, 35);
    await page.keyboard.up("q");
  }
  await advanceToFrame(page, frames);
  await expect(page.locator("#err")).toBeEmpty();
  return page.evaluate(
    () =>
      (window as unknown as Window & { __hybridCaptures: number[][] })
        .__hybridCaptures,
  );
}
test("scene keyboard controls and reset", async ({ page }) => {
  await page.goto(url + "?noglare");
  await page.locator("summary").click();
  await page.locator("#density").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('label[for="density"] output')).toHaveText("101%");
  expect(await page.evaluate("Clearwater.app.state.density")).toBe(1.01);
  await page.getByRole("button", { name: "Reset scene" }).click();
  expect(await page.evaluate("Clearwater.app.state.density")).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("form")).toBeHidden();
  await expect(page.locator("#err")).toBeEmpty();
});
test("reference: fixed water frame", async ({ page }) => {
  await page.goto(url + "?t=5&frames=1&noglare");
  await page.waitForFunction(
    'window.__frames === 1 || !document.querySelector("#err").hidden',
  );
  await expect(page.locator("#err")).toBeEmpty();
  expect(
    await page.evaluate(
      "[Clearwater.app.pending,document.querySelector('#scene').hidden,document.querySelector('canvas').getContext('webgl2').getError()]",
    ),
  ).toEqual([null, true, 0]);
  await expect(page.locator("canvas")).toHaveScreenshot("water.png", {
    maxDiffPixelRatio: 0.005,
    timeout: 30000,
  });
});
test("reference: active ripple after tap", async ({ page }) => {
  await page.goto(url + "?t=5&frames=3&noglare&tap=180,300");
  await page.waitForFunction("window.__frames === 3");
  await expect(page.locator("#err")).toBeEmpty();
  await expect(page.locator("canvas")).toHaveScreenshot("ripple.png", {
    maxDiffPixels: 50,
    timeout: 30000,
  });
});
test("reference: raw caustics", async ({ page }) => {
  await page.goto(url + "?t=5&frames=1&noglare&view=caus");
  await page.waitForFunction("window.__frames === 1");
  expect(
    await page.evaluate(
      "document.querySelector('canvas').getContext('webgl2').getError()",
    ),
  ).toBe(0);
  await expect(page.locator("canvas")).toHaveScreenshot("caustics.png", {
    maxDiffPixels: 50,
    timeout: 30000,
  });
});
test("compiles and links every shader pair on a fresh WebGL2 context", async ({
  page,
}) => {
  await page.goto(url + "?t=5&frames=1&noglare");
  const programs = await page.evaluate(() => {
    const registry = (
      window as Window &
        typeof globalThis & { Clearwater: typeof import("../../src") }
    ).Clearwater.shaders;
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) throw Error("WebGL2 unavailable");
    for (const [name, [vs, fs]] of Object.entries(registry)) {
      const program = gl.createProgram();
      for (const [type, src] of [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ] as const) {
        const shader = gl.createShader(type);
        if (!shader) throw Error(`Cannot create shader for ${name}`);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error(`${name}: ${gl.getProgramInfoLog(program)}`);
      gl.deleteProgram(program);
    }
    return Object.keys(registry);
  });
  expect(programs).toHaveLength(18);
});
for (const [name, query] of [
  ["glare", "pitch=-0.32"],
  ["nopost", "view=nopost&noglare"],
]) {
  test(`reference: ${name}`, async ({ page }) => {
    await page.goto(url + "?t=5&frames=1&" + query);
    await page.waitForFunction("window.__frames===1");
    expect(
      await page.evaluate(
        "document.querySelector('canvas').getContext('webgl2').getError()",
      ),
    ).toBe(0);
    if (name === "glare")
      expect(
        await page.evaluate(
          '!!document.querySelector("canvas").getContext("webgl2").getExtension("EXT_color_buffer_float")',
        ),
      ).toBe(true);
    await expect(page.locator("canvas")).toHaveScreenshot(`${name}.png`, {
      maxDiffPixels: 50,
      timeout: 30000,
    });
  });
}
for (const [name, width, height] of [
  ["mobile", 320, 480],
  ["desktop", 1280, 800],
] as const) {
  test(`reference: ${name} panel`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // Isolate layout from animated water and platform-specific GPU timing.
    await page.goto(url + "?t=5&frames=1&noglare");
    await page.addStyleTag({ content: "canvas {visibility:hidden}" });
    await page.locator("#scene").evaluate((el) => {
      el.removeAttribute("hidden");
    });
    await page.locator("summary").click();
    await expect(page.locator("form")).toBeVisible();
    await expect(page.locator("#scene")).toHaveScreenshot(`panel-${name}.png`, {
      timeout: 30000,
    });
  });
}
test("WebGL restoration retains the scene without navigating", async ({
  page,
}) => {
  await page.goto(url + "?t=5&frames=1&noglare");
  await page.waitForFunction("window.__frames===1");
  await page.evaluate(async () => {
    const canvas = document.querySelector("canvas")!;
    const slider = document.querySelector<HTMLInputElement>("#density")!;
    slider.value = "123";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    const ext = canvas
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!;
    const lost = new Promise((resolve) =>
      canvas.addEventListener("webglcontextlost", resolve, { once: true }),
    );
    ext.loseContext();
    await lost;
    const restored = new Promise((resolve) =>
      canvas.addEventListener("webglcontextrestored", resolve, { once: true }),
    );
    setTimeout(() => ext.restoreContext(), 50);
    await restored;
  });
  await page.waitForFunction("window.__frames===1");
  expect(await page.evaluate("Clearwater.app.state.density")).toBe(1.23);
  await expect(page.locator("#err")).toBeHidden();
  expect(
    await page.evaluate(
      "document.querySelector('canvas').getContext('webgl2').getError()",
    ),
  ).toBe(0);
});
test("debug overlay reports live textures even without GPU timers", async ({
  page,
}) => {
  await page.goto(url + "?debug&t=5&frames=2&noglare");
  await page.waitForFunction("window.__frames===2");
  const panel = page.locator("#dbg");
  await expect(panel).toContainText("16 textures");
  await expect(panel).toContainText("MiB");
  await expect(panel).toContainText("GPU");
  expect(
    await page.evaluate(
      "document.querySelector('canvas').getContext('webgl2').getError()",
    ),
  ).toBe(0);
});
test("changes presets and render scale live and saves a PNG", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let count = 0;
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        document.documentElement.dataset.audio = String(++count);
      }
    };
  });
  await page.goto(url + "?quality=low");
  await page.locator("summary").click();
  await expect(page.locator("html")).not.toHaveAttribute("data-audio", "1");
  await page.getByRole("button", { name: "Sound" }).click();
  await page.locator("#audio-enabled").check();
  await page.getByRole("button", { name: "Lagoon" }).click();
  await expect(page.locator("#density")).toHaveValue("72");
  await page.getByRole("button", { name: "Display" }).click();
  await page.locator("#quality").selectOption("custom");
  await page.locator("#apply").click();
  // Worker presentation follows the input canvas; foreground modes use just one.
  await expect(page.locator("canvas:last-of-type")).toHaveAttribute(
    "width",
    "306",
    { timeout: 30000 },
  );
  await expect(page.locator("html")).toHaveAttribute("data-audio", "1");
  await expect(page.locator("#audio-enabled")).toBeChecked();
  await expect(page.locator("#audio-status")).toBeEmpty();
  const saved = page.waitForEvent("download");
  await page.locator("#capture").click();
  expect((await saved).suggestedFilename()).toBe("clearwater.png");
  await expect(page.locator("#err")).toBeHidden();
  await page.reload();
  await expect(page.locator("#density")).toHaveValue("72");
});
for (const [name, hour, yaw, clouds] of [
  ["moonlight", 0, 0, 20],
  ["sunset", 17.5, 1.14, 52],
] as const) {
  test(`reference: sky ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 420 });
    await page.goto(
      `${url}?t=5&frames=1&noglare&hour=${hour}&pitch=0&yaw=${yaw}&clouds=${clouds}`,
    );
    await page.waitForFunction(
      'window.__frames===1 || !document.querySelector("#err").hidden',
    );
    await expect(page.locator("#err")).toBeEmpty();
    await expect(page.locator("canvas")).toHaveScreenshot(`${name}.png`, {
      maxDiffPixelRatio: 0.005,
      timeout: 30000,
    });
  });
}
test("sky controls drive time and release manual light settings", async ({
  page,
}) => {
  await page.goto(url + "?quality=low");
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Sky", exact: true }).click();
  await page.getByRole("button", { name: "Night" }).click();
  await expect(page.locator("#minutes")).toHaveValue("0");
  await expect(page.locator("#elevation")).toBeDisabled();
  await page.locator("#autoCycle").check();
  await expect(page.locator("#minutes")).not.toHaveValue("0", {
    timeout: 20000,
  });
  await page.locator("#clockMode").uncheck();
  await expect(page.locator("#autoCycle")).not.toBeChecked();
  await expect(page.locator("#elevation")).toBeEnabled();
  await expect(page.locator("#err")).toBeEmpty();
});
test("reference: storm across the water", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 420 });
  await page.goto(url + "?t=5&frames=4&noglare&weather=storm&pitch=-0.23");
  await page.waitForFunction(
    'window.__frames===4 || !document.querySelector("#err").hidden',
  );
  await expect(page.locator("#err")).toBeEmpty();
  await expect(page.locator("canvas")).toHaveScreenshot("storm.png", {
    maxDiffPixelRatio: 0.005,
    timeout: 60000,
  });
});
test("reference: floating leaves", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 420 });
  await page.goto(url + "?t=5&frames=1&noglare&leaves=90");
  await page.waitForFunction(
    'window.__frames===1 || !document.querySelector("#err").hidden',
  );
  await expect(page.locator("#err")).toBeEmpty();
  await expect(page.locator("canvas")).toHaveScreenshot("leaves.png", {
    maxDiffPixelRatio: 0.005,
    timeout: 30000,
  });
});
test("reference: underwater light and bubbles", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 420 });
  await page.goto(
    url + "?t=5&frames=1&noglare&bubbles=95&particles=175&rays=90",
  );
  await page.waitForFunction(
    'window.__frames===1 || !document.querySelector("#err").hidden',
  );
  await expect(page.locator("#err")).toBeEmpty();
  await expect(page.locator("canvas")).toHaveScreenshot("underwater.png", {
    maxDiffPixelRatio: 0.005,
    timeout: 30000,
  });
});
test("camera mode, projection and manual override without branding", async ({
  page,
}) => {
  await page.goto(url + "?quality=low");
  await expect(page.locator("#credit")).toHaveCount(0);
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Camera" }).click();
  await page.getByRole("button", { name: "Surface" }).click();
  await page.locator("#fov").press("ArrowLeft");
  await expect(page.locator("#fov")).toHaveAttribute("aria-valuetext", "63°");
  await page.locator("#motion").selectOption("ambient");
  await page.locator("summary").click();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.mouse.click(60, 200);
  await expect(page.locator("#motion")).toHaveValue("manual");
  await expect(page.locator("#err")).toBeEmpty();
});
for (const bed of ["sand", "river", "rock"])
  test(`reference: seabed ${bed}`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 420 });
    await page.goto(url + `?t=5&frames=1&noglare&pitch=-1.08&bed=${bed}`);
    await page.waitForFunction(
      'window.__frames===1 || !document.querySelector("#err").hidden',
    );
    await expect(page.locator("#err")).toBeEmpty();
    await expect(page.locator("#seabed")).toHaveValue(bed);
    await expect(page.locator("canvas")).toHaveScreenshot(`bed-${bed}.png`, {
      maxDiffPixels: 50,
      timeout: 30000,
    });
  });
for (const [name, pitch] of [
  ["shoal", -0.7],
  ["shoal-low", -0.32],
] as const)
  test(`reference: boulders ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 420 });
    await page.goto(
      url +
        `?t=5&frames=1&noglare&pitch=${pitch}&bed=sand&boulders=100&grass=90`,
    );
    await page.waitForFunction(
      'window.__frames===1 || !document.querySelector("#err").hidden',
    );
    await expect(page.locator("#err")).toBeEmpty();
    await expect(page.locator("canvas")).toHaveScreenshot(`${name}.png`, {
      maxDiffPixels: 50,
      timeout: 30000,
    });
  });
for (const [name, pitch] of [
  ["dive", -0.35],
  ["window", 1.55],
  ["below", 0.1],
  ["waterline", 0],
] as const)
  test(`reference: submerged ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 420 });
    await page.goto(
      url +
        `?t=5&frames=1&noglare&pitch=${pitch}&height=${name === "waterline" ? 0 : -0.6}&fov=${name === "window" ? 112 : 64}&bed=river&boulders=90&grass=60`,
    );
    await page.waitForFunction(
      'window.__frames===1 || !document.querySelector("#err").hidden',
    );
    await expect(page.locator("#err")).toBeEmpty();
    await expect(page.locator("canvas")).toHaveScreenshot(`${name}.png`, {
      maxDiffPixels: 50,
      timeout: 30000,
    });
  });
for (const [name, params] of [
  ["beach", "shore=100&pitch=-0.4"],
  ["headland", "shore=80&pitch=-.12&yaw=.45&hour=16"],
  [
    "pine-cove",
    "shore=77&vegetation=95&pitch=-.19&yaw=.08&hour=16.7&weather=cloudy&clouds=12",
  ],
  ["shallows", "shore=84&height=-.27&pitch=.08&yaw=.35"],
  ["surf", "shore=72&height=.43&pitch=-.1&yaw=-.42&boulders=92"],
] as const)
  test(`reference: coast ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 420 });
    await page.goto(url + `?t=5&frames=1&noglare&bed=sand&${params}`);
    await page.waitForFunction(
      'window.__frames===1 || !document.querySelector("#err").hidden',
    );
    await expect(page.locator("#err")).toBeEmpty();
    await expect(page.locator("canvas")).toHaveScreenshot(`${name}.png`, {
      maxDiffPixels: 50,
      timeout: 30000,
    });
  });
test("reference: Lagoon optics", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto(url + "?lagoon&t=5&frames=1&noglare");
  await page.waitForFunction("window.__frames===1");
  await expect(page.locator("#activeShader")).toHaveText("Active: lagoon");
  await expect(page.locator("canvas")).toHaveScreenshot("lagoon-optics.png", {
    maxDiffPixels: 50,
    timeout: 30000,
  });
});
test("switches Safe to Lagoon optics live", async ({ page }) => {
  await page.goto(url + "?safe&quality=low");
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Display" }).click();
  await page.locator("#shader").selectOption("lagoon");
  await page.locator("#applyShader").click();
  await expect(page.locator("#activeShader")).toHaveText("Active: lagoon");
  await page.locator("#deepBlue").click();
  await expect(page.locator("#Shelf")).toHaveValue("170");
  await expect(page.locator("#err")).toBeEmpty();
});
test("live recovery isolates saved rocks and returns in Safe mode", async ({
  page,
}) => {
  await page.goto(url + "?lagoon&boulders=90&quality=low");
  await page.evaluate(async () => {
    const canvas = document.querySelector("canvas")!;
    const ext = canvas
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!;
    const lost = new Promise((resolve) =>
      canvas.addEventListener("webglcontextlost", resolve, { once: true }),
    );
    ext.loseContext();
    await lost;
    setTimeout(() => ext.restoreContext(), 100);
  });
  await expect(page.locator("#activeShader")).toHaveText("Active: safe", {
    timeout: 30000,
  });
  await expect(page.locator("#err")).toBeHidden();
  await expect(page.locator("#boulders")).toBeDisabled();
  await expect(page.locator("#boulders")).toHaveValue("90");
  await page.reload();
  await expect(page.locator("#activeShader")).toHaveText("Active: safe");
});
test("reference: Lagoon sunset", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto(
    url +
      "?lagoon&t=5&frames=1&noglare&hour=17.3&yaw=1.13&pitch=-.12&clouds=48&bed=sand",
  );
  await page.waitForFunction("window.__frames===1");
  await expect(page.locator("#activeShader")).toHaveText("Active: lagoon");
  await expect(page.locator("canvas")).toHaveScreenshot("lagoon-sunset.png", {
    maxDiffPixels: 50,
    timeout: 30000,
  });
});
test("reference: Lagoon reef", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto(
    url + "?lagoon&t=5&frames=1&noglare&bed=sand&pitch=-.55&reef=90",
  );
  await page.waitForFunction("window.__frames===1");
  await expect(page.locator("#activeShader")).toHaveText("Active: lagoon");
  await expect(page.locator("#Reef")).toHaveValue("90");
  await expect(page.locator("#boulders")).toBeDisabled();
  await expect(page.locator("canvas")).toHaveScreenshot("lagoon-reef.png", {
    maxDiffPixels: 50,
    timeout: 30000,
  });
});
test("loader offers Safe mode while the first GPU frame is pending", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const wait = proto.clientWaitSync;
    proto.clientWaitSync = function (...args) {
      return document.body.dataset.resume
        ? wait.apply(this, args)
        : this.TIMEOUT_EXPIRED;
    };
  });
  await page.goto(url + "?lagoon&quality=low");
  await expect(page.locator("#stage")).toHaveText("Rendering first frame…");
  await expect(page.locator("#loading")).toBeVisible();
  await expect(page.locator("#safeStart")).toHaveAttribute(
    "href",
    /safe.*quality=low/,
  );
  await page.evaluate(() => {
    document.body.dataset.resume = "1";
  });
  await expect(page.locator("#loading")).toBeHidden({ timeout: 30000 });
  await expect(page.locator("#err")).toBeHidden();
});
test("Display remains interactive while a parallel Full link is pending", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const ext = proto.getExtension,
      parameter = proto.getProgramParameter;
    Object.defineProperty(proto, "getExtension", {
      value: function (this: WebGL2RenderingContext, name: string) {
        return name === "KHR_parallel_shader_compile"
          ? { COMPLETION_STATUS_KHR: 0x91b1 }
          : ext.call(this, name);
      },
    });
    proto.getProgramParameter = function (program, key) {
      if (key === 0x91b1) return document.body.dataset.release === "yes";
      return parameter.call(this, program, key);
    };
  });
  await page.goto(url + "?main&safe&quality=low&shore=0");
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Display" }).click();
  await page.locator("#shader").selectOption("full");
  await page.locator("#applyShader").click();
  await expect(page.locator("#activeShader")).toContainText("Preparing Full");
  await page.getByRole("button", { name: "Water", exact: true }).click();
  await page.locator("#density").press("ArrowRight");
  await expect(page.locator("#density")).toHaveValue("101");
  await page.evaluate(() => {
    document.body.dataset.release = "yes";
  });
  await expect(page.locator("#activeShader")).toHaveText("Active: full", {
    timeout: 30000,
  });
  await expect(page.locator("#err")).toBeEmpty();
});
test("Full worker presents frames, exports PNG and releases the renderer on switch", async ({
  page,
}) => {
  await page.goto(url + "?safe&quality=low");
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Display" }).click();
  const shader = page.locator("#shader");
  await shader.selectOption("full");
  const spawned = page.waitForEvent("worker");
  await page.locator("#applyShader").click();
  const worker = await spawned;
  const screen = page.locator("canvas[data-renderer=worker]");
  await expect(screen).toBeVisible({ timeout: 30000 });
  await expect(screen).toHaveAttribute("width", "180");
  await expect(page.locator("#activeShader")).toHaveText("Active: full");
  const saved = page.waitForEvent("download");
  await page.locator("#capture").click();
  expect((await saved).suggestedFilename()).toBe("clearwater.png");
  const closed = new Promise<void>((resolve) =>
    worker.once("close", () => resolve()),
  );
  await shader.selectOption("lagoon");
  await page.locator("#applyShader").click();
  await closed;
  await expect(screen).toHaveCount(0);
  await expect(page.locator("#activeShader")).toHaveText("Active: lagoon");
  await expect(page.locator("#err")).toBeEmpty();
});
test("can cancel Full while worker startup is blocked", async ({ page }) => {
  await page.goto(url + "?safe&quality=low");
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Display" }).click();
  // Simulate a blocked driver in the worker without depending on GPU timings.
  await page.evaluate(() => {
    document.getElementById("workerSource")!.textContent =
      "self.onmessage=()=>{const end=performance.now()+5000;while(performance.now()<end){}}";
  });
  const shader = page.locator("#shader");
  await shader.selectOption("full");
  await page.locator("#applyShader").click();
  await expect(page.locator("#activeShader")).toContainText("Preparing Full");
  await shader.selectOption("safe");
  await page.locator("#applyShader").click();
  await expect(page.locator("#activeShader")).toHaveText("Active: safe");
  await expect(page.locator("canvas[data-renderer=worker]")).toHaveCount(0);
});
test("live FPS cap keeps the Full worker and reports frame intervals", async ({
  page,
}) => {
  await page.goto(url + "?full&quality=low&fps=30&debug");
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Display" }).click();
  const worker = page.workers()[0];
  const fps = page.locator("#fps");
  await expect(fps).toHaveValue("30");
  await expect(page.locator("#dbg")).toContainText("Worker · 30 FPS", {
    timeout: 30000,
  });
  await expect(page.locator("#dbg")).toContainText("P95");
  await page.locator("#copyPerformance").click();
  const report = JSON.parse(
    await page.locator("#performanceText").inputValue(),
  );
  expect(report.thread).toBe("Worker");
  expect(report.resources.objects.textures.live).toBeGreaterThan(0);
  expect(report.resources.peakTextureBytes).toBeGreaterThanOrEqual(
    report.resources.textureBytes,
  );
  expect(report.fpsLimit).toBe(30);
  expect(report.presentationMs.samples).toBeGreaterThan(0);
  await fps.selectOption("60");
  await expect(page.locator("#dbg")).toContainText("Worker · 60 FPS", {
    timeout: 30000,
  });
  expect(page.workers()[0]).toBe(worker);
  await expect(page.locator("#err")).toBeEmpty();
});
test("JSON editor round trip, rejection and deferred shader switch", async ({
  page,
}) => {
  await page.goto(url + "?lagoon&quality=low&caustics=bad");
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Display" }).click();
  await page.locator("#copyJson").click();
  const editor = page.locator("#jsonText");
  const data = JSON.parse(await editor.inputValue());
  expect(data.settings.causMode).toBe("auto");
  data.settings.Mirror = 145;
  data.settings.shader = "full";
  data.scene.density = 123;
  data.pose.x = 4;
  const load = async () => {
    await editor.fill(JSON.stringify(data));
    await page.locator("#pasteJson").click();
  };
  await load();
  await expect(page.locator("#notice")).toContainText("Loaded");
  await expect(page.locator("#density")).toHaveValue("123");
  await page.locator("#copyJson").click();
  expect(JSON.parse(await editor.inputValue())).toEqual(data);
  data.settings.Mirror = -1;
  data.scene.density = 99;
  await load();
  await expect(page.locator("#notice")).toContainText("Invalid");
  await expect(page.locator("#density")).toHaveValue("123");
  await expect(page.locator("canvas[data-renderer=worker]")).toHaveCount(0);
  await expect(page.locator("#err")).toBeEmpty();
});
test("hybrid candidate validation matches Full across wave times and camera pitches", async ({
  page,
}) => {
  async function frame(option: string, pitch: string, time: number) {
    await page.goto(
      url +
        `?full&t=${time}&frames=1&quality=low&bed=sand&pitch=${pitch}&boulders=95${option}`,
    );
    await page.waitForFunction(
      'window.__frames===1 || !document.querySelector("#err").hidden',
    );
    await expect(page.locator("#err")).toBeEmpty();
    await expect(page.locator("#activeShader")).toHaveText("Active: full");
    return page.evaluate(() => {
      const gl = document
        .querySelector<HTMLCanvasElement>("#c")!
        .getContext("webgl2")!;
      const data = new Uint8Array(
        gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
      );
      gl.readPixels(
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      );
      if (gl.getError()) throw Error("GL error");
      return Array.from(data);
    });
  }
  for (const { pitch, time } of [
    { pitch: "-.7", time: 0 },
    { pitch: "-.7", time: 5 },
    { pitch: "-.35", time: 10 },
  ]) {
    const full = await frame("", pitch, time),
      hybrid = await frame("&hybrid", pitch, time),
      mask = await frame("&hybrid=mask", pitch, time);
    let hits = 0,
      changed = 0,
      error = 0;
    const pixelErrors: number[] = [];
    for (let i = 0; i < full.length; i += 4) {
      if (mask[i + 1] > hybrid[i + 1] + 10) hits++;
      let pixel = 0;
      for (let j = i; j < i + 3; j++) {
        const d = Math.abs(full[j] - hybrid[j]);
        error += d;
        pixel = Math.max(pixel, d);
        if (d) changed++;
      }
      pixelErrors.push(pixel);
    }
    pixelErrors.sort((a, b) => a - b);
    const mae = error / (full.length * 0.75),
      p95 = pixelErrors[Math.floor(pixelErrors.length * 0.95)];
    console.log({
      pitch,
      time,
      hits,
      accepted: hits / pixelErrors.length,
      changed,
      mae,
      p95,
    });
    expect(hits).toBeGreaterThan(30);
    expect(changed).toBeGreaterThan(30);
    expect(mae).toBeLessThan(4);
    expect(p95).toBeLessThan(64);
  }
});
test("hybrid stays close to Full across deterministic frames at a fixed wave phase", async ({
  page,
}) => {
  await installPixelCapture(page);
  async function sequence(mode: string) {
    return captureSequence(
      page,
      `?full&t=5&frames=6&main&quality=low&bed=sand&pitch=-.7&boulders=95${mode}`,
      6,
    );
  }
  const full = await sequence(""),
    hybrid = await sequence("&hybrid");
  expect(full).toHaveLength(6);
  expect(hybrid).toHaveLength(6);
  let totalError = 0,
    values = 0,
    changed = 0;
  const errors: number[] = [];
  for (let frame = 0; frame < 6; frame++) {
    expect(hybrid[frame]).toHaveLength(full[frame].length);
    for (let i = 0; i < full[frame].length; i += 4) {
      let pixel = 0;
      for (let channel = 0; channel < 3; channel++) {
        const delta = Math.abs(
          full[frame][i + channel] - hybrid[frame][i + channel],
        );
        totalError += delta;
        values++;
        pixel = Math.max(pixel, delta);
        if (delta) changed++;
      }
      errors.push(pixel);
    }
  }
  errors.sort((a, b) => a - b);
  const mae = totalError / values,
    p95 = errors[Math.floor(errors.length * 0.95)];
  let motion = 0;
  for (let i = 0; i < full[0].length; i++)
    if (full[0][i] !== full[5][i]) motion++;
  console.log({ frames: full.length, mae, p95, changed, motion });
  expect(mae).toBeLessThan(4);
  expect(p95).toBeLessThan(64);
});

test("hybrid remains stable through a repeatable horizon sweep and return", async ({
  page,
}) => {
  await installPixelCapture(page);
  const query =
    "?full&t=5&frames=8&main&quality=low&bed=sand&pitch=-.7&boulders=95";
  const full = await captureSequence(page, query, 8, true),
    hybrid = await captureSequence(page, query + "&hybrid", 8, true);
  expect(full).toHaveLength(8);
  expect(hybrid).toHaveLength(8);
  let total = 0,
    count = 0,
    moved = 0;
  const errors: number[] = [];
  for (let frame = 0; frame < 8; frame++)
    for (let i = 0; i < full[frame].length; i += 4) {
      let pixel = 0;
      for (let channel = 0; channel < 3; channel++) {
        const delta = Math.abs(
          full[frame][i + channel] - hybrid[frame][i + channel],
        );
        total += delta;
        count++;
        pixel = Math.max(pixel, delta);
      }
      errors.push(pixel);
      if (frame === 3 && full[0][i] !== full[frame][i]) moved++;
    }
  errors.sort((a, b) => a - b);
  const mae = total / count,
    p95 = errors[Math.floor(errors.length * 0.95)];
  console.log({ frames: full.length, mae, p95, moved });
  expect(moved).toBeGreaterThan(100);
  expect(mae).toBeLessThan(4);
  expect(p95).toBeLessThan(64);
});

test("hybrid transitions cleanly as the camera descends through the waterline", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 360, height: 270 });
  await installPixelCapture(page, 4);
  const query =
    "?full&t=5&frames=40&main&quality=low&bed=sand&pitch=-.7&boulders=95";
  const full = await captureSequence(page, query, 40, false, true),
    hybrid = await captureSequence(page, query + "&hybrid", 40, false, true);
  expect(full).toHaveLength(10);
  expect(hybrid).toHaveLength(10);
  let total = 0,
    count = 0,
    crossing = 0;
  const errors: number[] = [];
  for (let frame = 0; frame < 10; frame++)
    for (let i = 0; i < full[frame].length; i += 4) {
      let pixel = 0;
      for (let channel = 0; channel < 3; channel++) {
        const delta = Math.abs(
          full[frame][i + channel] - hybrid[frame][i + channel],
        );
        total += delta;
        count++;
        pixel = Math.max(pixel, delta);
      }
      errors.push(pixel);
    }
  for (let i = 0; i < full[0].length; i += 4)
    if (
      full[0][i] !== full[4][i] ||
      full[0][i + 1] !== full[4][i + 1] ||
      full[0][i + 2] !== full[4][i + 2]
    )
      crossing++;
  errors.sort((a, b) => a - b);
  const mae = total / count,
    p95 = errors[Math.floor(errors.length * 0.95)];
  console.log({ frames: full.length, mae, p95, crossing });
  expect(crossing).toBeGreaterThan(100);
  expect(mae).toBeLessThan(4);
  expect(p95).toBeLessThan(64);
});

test("empty geometry frustum leaves the Full water image unchanged", async ({
  page,
}) => {
  async function capture(mode: string) {
    await page.goto(
      url +
        `?full&t=5&frames=1&main&quality=low&bed=sand&yaw=3.14159265&boulders=95${mode}`,
    );
    await page.waitForFunction(
      'window.__frames===1 || !document.querySelector("#err").hidden',
    );
    await expect(page.locator("#err")).toBeEmpty();
    return page.evaluate(() => {
      const gl = document
        .querySelector<HTMLCanvasElement>("canvas")!
        .getContext("webgl2")!;
      const pixels = new Uint8Array(
        gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
      );
      gl.readPixels(
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      if (gl.getError()) throw Error("GL error");
      return Array.from(pixels);
    });
  }
  const full = await capture(""),
    hybrid = await capture("&hybrid");
  expect(hybrid).toEqual(full);
});

test("live hybrid worker releases geometry on switching to Safe", async ({
  page,
}) => {
  await page.goto(url + "?full&hybrid&quality=low&boulders=95&debug");
  const screen = page.locator("canvas[data-renderer=worker]");
  await expect(screen).toBeVisible({ timeout: 30000 });
  await expect(page.locator("#dbg")).toContainText("Worker", {
    timeout: 30000,
  });
  await page.locator("summary").click();
  await page.getByRole("button", { name: "Display" }).click();
  await page.locator("#copyPerformance").click();
  const report = JSON.parse(
    await page.locator("#performanceText").inputValue(),
  );
  expect(report.resources.objects.vertexArrays.live).toBeGreaterThanOrEqual(10);
  await page.locator("#shader").selectOption("safe");
  await page.locator("#applyShader").click();
  await expect(screen).toHaveCount(0);
  await expect(page.locator("#activeShader")).toHaveText("Active: safe");
  await expect(page.locator("#err")).toBeEmpty();
});

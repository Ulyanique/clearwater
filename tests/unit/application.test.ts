// @vitest-environment jsdom
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { mock } from "../mockGL";
import { start } from "../../src/app/application";
import markup from "../../src/ui/controls.html?raw";
let canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  tick: FrameRequestCallback;
beforeEach(() => {
  document.body.innerHTML = "<canvas></canvas>" + markup;
  canvas = document.querySelector("canvas")!;
  image = new Image();
  vi.stubGlobal(
    "Image",
    class {
      constructor() {
        return image;
      }
    },
  );
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    tick = fn;
    return 10;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete window.__frames;
});
it("boots the real entry point, uploads the texture, adapts size and cleans up on departure", async () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  history.replaceState({}, "", "?noglare&debug");
  const { app } = await import("../../src/main");
  expect(app.pending).toBeNull();
  expect(app.state.density).toBe(1);
  image.dispatchEvent(new Event("load"));
  expect(app.pending).toBe(10);
  window.dispatchEvent(new Event("resize"));
  const width = canvas.width;
  for (let i = 0; i < 92; i++) tick(i * 35);
  expect(canvas.width).toBeLessThan(width);
  expect(document.getElementById("dbg")?.textContent).toContain("fps");
  window.dispatchEvent(
    new PageTransitionEvent("pagehide", { persisted: true }),
  );
  expect(app.pending).toBe(10);
  window.dispatchEvent(new PageTransitionEvent("pagehide"));
  expect(app.pending).toBeNull();
  app.dispose();
  for (const [created, deleted] of [
    [gl.createBuffer, gl.deleteBuffer],
    [gl.createTexture, gl.deleteTexture],
    [gl.createFramebuffer, gl.deleteFramebuffer],
    [gl.createProgram, gl.deleteProgram],
    [gl.createVertexArray, gl.deleteVertexArray],
  ])
    expect(deleted.mock.calls.length).toBe(created.mock.calls.length);
});
it("honors fixed frame limits and a URL tap", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  const app = start(
    canvas,
    "bed",
    new URLSearchParams("noglare&debug&t=0&frames=1&tap=512,384"),
  );
  image.dispatchEvent(new Event("load"));
  tick(1);
  expect(window.__frames).toBe(1);
  expect(document.getElementById("dbg")?.textContent).toContain("Fixed time");
  expect(app.pending).toBeNull();
  expect(gl.uniform4f.mock.calls[0][4]).toBe(0.07);
  app.dispose();
});
it("pauses across visibility changes and waits for context restoration", () => {
  const { context } = mock();
  canvas.getContext = context;
  vi.stubGlobal("devicePixelRatio", 2);

  const app = start(canvas, "bed", new URLSearchParams("noglare"));
  image.dispatchEvent(new Event("load"));
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(app.pending).toBeNull();
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(app.pending).toBe(10);
  canvas.setPointerCapture = vi.fn();
  canvas.dispatchEvent(new MouseEvent("pointerdown"));
  tick(1);
  canvas.dispatchEvent(new MouseEvent("pointerup"));
  canvas.dispatchEvent(new Event("webglcontextlost"));
  expect(app.pending).toBeNull();
  expect(document.querySelector("details")?.hidden).toBe(true);
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  expect(document.querySelector("details")?.hidden).toBe(false);
  expect(app.pending).toBeNull();
  image.dispatchEvent(new Event("load"));
  expect(app.pending).toBe(10);
  context.mockReturnValueOnce(null);
  canvas.dispatchEvent(new Event("webglcontextlost"));
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  expect(document.querySelector("#err")?.textContent).toContain(
    "recovery failed",
  );
  app.dispose();
});
it("reports decode failure without starting the loop", () => {
  canvas.getContext = mock().context;
  const app = start(canvas, "bad", new URLSearchParams("noglare"));
  image.dispatchEvent(new Event("error"));
  expect(document.getElementById("err")?.textContent).toContain("decode");
  expect(app.pending).toBeNull();
  app.dispose();
});
it("rolls back partially initialized resources", () => {
  const { gl, context } = mock();
  canvas.getContext = context;
  gl.createTexture.mockReturnValueOnce(null as never);
  expect(() => start(canvas, "", new URLSearchParams())).toThrow(/texture/);
  expect(gl.deleteBuffer).toHaveBeenCalledOnce();
  expect(gl.deleteVertexArray).toHaveBeenCalledOnce();
});
it("releases every context generation and ignores stale image events", () => {
  const { gl, context } = mock();
  canvas.getContext = context;
  vi.stubGlobal("devicePixelRatio", 0);
  const app = start(canvas, "bed", new URLSearchParams("noglare"));
  for (let i = 0; i < 3; i++) {
    const previous = image;
    canvas.dispatchEvent(new Event("webglcontextlost"));
    image = document.createElement("img");
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    previous.dispatchEvent(new Event("load"));
    expect(app.pending).toBeNull();
    image.dispatchEvent(new Event("load"));
    expect(app.pending).toBe(10);
  }
  app.dispose();
  expect(gl.deleteTexture.mock.calls.length).toBe(
    gl.createTexture.mock.calls.length,
  );
  expect(gl.deleteProgram.mock.calls.length).toBe(
    gl.createProgram.mock.calls.length,
  );
});
it("locks low resolution and skips diffraction kernels even with float support", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  const app = start(canvas, "bed", new URLSearchParams("quality=low"));
  image.dispatchEvent(new Event("load"));
  tick(1);
  expect(canvas.width).toBe(innerWidth / 2);
  expect(gl.drawElementsInstanced).toHaveBeenCalledOnce();
  expect(gl.drawElementsInstanced.mock.calls[0][1]).toBe(128 * 259 - 1);
  expect(gl.colorMask).toHaveBeenCalledWith(true, true, true, false);
  expect(gl.texSubImage2D).toHaveBeenCalledTimes(2);
  app.dispose();
});
it("rebuilds display resources on demand and reports allocation failure", () => {
  const { context } = mock();
  canvas.getContext = context;
  const app = start(canvas, "bed", new URLSearchParams("noglare"));
  const quality = document.querySelector<HTMLSelectElement>("#quality")!;
  quality.value = "low";
  quality.dispatchEvent(new Event("input"));
  document.getElementById("monitor")!.click();
  document.getElementById("apply")!.click();
  expect(canvas.width).toBe(innerWidth / 2);
  expect(document.getElementById("dbg")?.hidden).toBe(false);
  context.mockReturnValueOnce(null);
  const blocked = vi.spyOn(history, "replaceState").mockImplementation(() => {
    throw Error();
  });
  document.getElementById("apply")!.click();
  expect(document.getElementById("notice")?.textContent).toContain("Could not");
  blocked.mockRestore();
  app.dispose();
});
it("renders the moon after selecting the night viewpoint", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  const app = start(canvas, "bed", new URLSearchParams("noglare"));
  image.dispatchEvent(new Event("load"));
  document.querySelector<HTMLButtonElement>('[data-hour="0"]')!.click();
  tick(0);
  const direction = gl.uniform3fv.mock.calls[0][1];
  expect(direction[1]).toBeCloseTo(0.46);
  expect(direction[0]).toBeCloseTo(0);
  app.dispose();
});
it("connects shift-drag samples across frames without repeating stationary impulses", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  canvas.setPointerCapture = vi.fn();
  const app = start(canvas, "bed", new URLSearchParams("t=1&frames=4&noglare"));
  image.dispatchEvent(new Event("load"));
  canvas.dispatchEvent(
    new MouseEvent("pointerdown", {
      shiftKey: true,
      clientX: 480,
      clientY: 384,
    }),
  );
  tick(1);
  canvas.dispatchEvent(
    new MouseEvent("pointermove", { clientX: 540, clientY: 384 }),
  );
  tick(2);
  tick(3);
  expect(gl.uniform4f.mock.calls.map((call) => call[4])).toEqual([
    0.07 * 0.24,
    0.07 * 0.24,
    0,
  ]);
  canvas.dispatchEvent(new MouseEvent("pointermove", { clientY: -10000 }));
  tick(4);
  expect(gl.uniform4f.mock.calls.at(-1)?.[4]).toBe(0);
  app.dispose();
});
it("compiles coastal rendering once on demand and reuses both variants", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  const app = start(canvas, "bed", new URLSearchParams("noglare&t=2&frames=5"));
  image.dispatchEvent(new Event("load"));
  tick(1);
  const uploads = gl.texSubImage2D.mock.calls.length;
  const total = gl.createProgram.mock.calls.length;
  const shore = document.querySelector<HTMLInputElement>("#shore")!;
  for (const [i, n] of [80, 100, 0, 70].entries()) {
    shore.valueAsNumber = n;
    shore.dispatchEvent(new Event("input", { bubbles: true }));
    tick(i + 2);
    expect(gl.createProgram.mock.calls.length).toBe(total + 1);
    expect(gl.texSubImage2D.mock.calls.length).toBe(uploads + 1);
  }
  app.dispose();
  expect(gl.deleteProgram.mock.calls.length).toBe(total + 1);
});
it("does not allocate a foliage texture for bare dunes", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  const app = start(
    canvas,
    "bed",
    new URLSearchParams("noglare&t=2&frames=2&shore=88&vegetation=0"),
  );
  image.dispatchEvent(new Event("load"));
  const programs = gl.createProgram.mock.calls.length;
  expect(
    gl.shaderSource.mock.calls.some(([, src]) =>
      src.includes("#define BARE_COAST"),
    ),
  ).toBe(true);
  const uploads = gl.texSubImage2D.mock.calls.length;
  tick(1);
  expect(gl.texSubImage2D.mock.calls.length).toBe(uploads);
  const field = document.querySelector<HTMLInputElement>("#vegetation")!;
  field.value = "80";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  tick(2);
  expect(gl.createProgram.mock.calls.length).toBe(programs + 1);
  expect(gl.texSubImage2D.mock.calls.length).toBe(uploads + 1);
  app.dispose();
  expect(gl.deleteTexture.mock.calls.length).toBe(
    gl.createTexture.mock.calls.length,
  );
});
it.each(["", "noglare"])(
  "waits for GPU retirement, then restores full Auto effects: %s",
  (query) => {
    const { gl, context } = mock();
    canvas.getContext = context;
    const app = start(canvas, "bed", new URLSearchParams(query));
    image.dispatchEvent(new Event("load"));
    tick(0);
    const w = canvas.width;
    gl.clientWaitSync.mockReturnValueOnce(gl.TIMEOUT_EXPIRED);
    tick(16);
    expect(gl.fenceSync).toHaveBeenCalledOnce();
    tick(32);
    expect(canvas.width).toBe(w);
    tick(1032);
    expect(canvas.width).toBeLessThan(w);
    for (let i = 1; i <= 130; i++) tick(1032 + i * 10);
    expect(canvas.width).toBeGreaterThan(w);
    expect(gl.drawElementsInstanced.mock.calls.at(-1)![1]).toBe(256 * 515 - 1);
    app.dispose();
    expect(gl.deleteSync.mock.calls.length).toBe(
      gl.fenceSync.mock.calls.length,
    );
    expect(gl.deleteTexture.mock.calls.length).toBe(
      gl.createTexture.mock.calls.length,
    );
  },
);
it.each([1, 2])(
  "recovers from %i coastal link failures without retrying every frame",
  (failures) => {
    const { context, gl } = mock();
    canvas.getContext = context;
    const app = start(
      canvas,
      "bed",
      new URLSearchParams("noglare&t=2&frames=3&shore=0"),
    );
    image.dispatchEvent(new Event("load"));
    tick(1);
    const count = gl.createProgram.mock.calls.length,
      uploads = gl.texSubImage2D.mock.calls.length;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    gl.getProgramInfoLog.mockReturnValue("");
    for (let i = 0; i < failures; i++)
      gl.getProgramParameter.mockReturnValueOnce(0);
    const shore = document.querySelector<HTMLInputElement>("#shore")!;
    shore.value = "80";
    shore.dispatchEvent(new Event("input", { bubbles: true }));
    tick(2);
    tick(3);
    expect(window.__frames).toBe(3);
    expect(app.state.shore).toBe(0.8);
    expect(gl.createProgram.mock.calls.length).toBe(count + 2);
    expect(gl.texSubImage2D.mock.calls.length).toBe(uploads);
    app.dispose();
    expect(gl.deleteProgram.mock.calls.length).toBe(count + 2);
  },
);
it("avoids both heavy shaders on Windows even with a saved shore", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Windows NT 10.0");
  const { gl, context } = mock();
  canvas.getContext = context;
  const app = start(canvas, "bed", new URLSearchParams("shore=90"));
  image.dispatchEvent(new Event("load"));
  tick(0);
  const sources = gl.shaderSource.mock.calls.map(([, s]) => s).join("");
  expect(sources).toContain("Lagoon optics");
  expect(sources).not.toContain("vegetationView");
  expect(app.state.shore).toBe(0.9);
  app.dispose();
});
it("switches from safe to Lagoon, changes optics live and overrides caustics", () => {
  const { gl, context } = mock();
  canvas.getContext = context;
  gl.getActiveUniform.mockReturnValue({ name: "uMirror" });
  const app = start(canvas, "bed", new URLSearchParams("safe&quality=low"));
  const get = (id: string) => document.getElementById(id) as HTMLInputElement;
  get("shader").value = "lagoon";
  get("shader").dispatchEvent(new Event("change"));
  get("causMode").value = "rgb";
  get("applyShader").click();
  image.dispatchEvent(new Event("load"));
  tick(1);
  expect(gl.drawElementsInstanced).toHaveBeenCalledTimes(3);
  expect(get("activeShader").textContent).toContain("lagoon");
  const count = gl.createProgram.mock.calls.length;
  get("Mirror").value = "180";
  get("Mirror").dispatchEvent(new Event("input"));
  tick(2);
  expect(gl.uniform1f).toHaveBeenCalledWith(42, 1.8);
  get("Reef").value = "90";
  get("Reef").dispatchEvent(new Event("input"));
  tick(3);
  expect(get("Reef").getAttribute("aria-valuetext")).toBe("90%");
  get("crystal").click();
  expect(get("Mirror").value).toBe("65");
  get("resetOptics").click();
  expect(get("Mirror").value).toBe("110");
  expect(get("Reef").value).toBe("0");
  expect(gl.createProgram.mock.calls.length).toBe(count);
  app.dispose();
});
it.each(["lagoon", "full"])("recovers from %s shader failure", (mode) => {
  const { gl, context } = mock();
  canvas.getContext = context;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  let fail = false;
  gl.shaderSource.mockImplementation((_, s: string) => {
    if (s.includes("Lagoon optics") || s.includes("vegetationView"))
      fail = true;
  });
  gl.getShaderParameter.mockImplementation(() => {
    const valid = !fail;
    fail = false;
    return valid;
  });
  const app = start(canvas, "bed", new URLSearchParams(mode + "&shore=0"));
  expect(document.getElementById("activeShader")!.textContent).toContain(
    "safe",
  );
  app.dispose();
});
it("isolates persisted rocks and avoids repeated failed recovery", () => {
  const { gl, context } = mock();
  canvas.getContext = context;
  const query = new URLSearchParams("full&boulders=95&caustics=rgb");
  const app = start(canvas, "bed", query);
  canvas.dispatchEvent(new Event("webglcontextlost"));
  gl.shaderSource.mockClear();
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  image.dispatchEvent(new Event("load"));
  tick(0);
  expect(query.has("safe")).toBe(true);
  expect(query.has("full")).toBe(false);
  expect(app.state.boulders).toBe(0.95);
  expect(gl.shaderSource.mock.calls.map(([, s]) => s).join("")).not.toContain(
    "struct Stone",
  );
  expect(document.querySelector<HTMLInputElement>("#boulders")!.disabled).toBe(
    true,
  );
  expect(gl.drawElementsInstanced).toHaveBeenCalledOnce();
  canvas.dispatchEvent(new Event("webglcontextlost"));
  context.mockReturnValueOnce(null);
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  const count = context.mock.calls.length;
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  expect(context.mock.calls.length).toBe(count);
  app.dispose();
});
it("clamps Lagoon optics from the URL and ignores nonfinite values", () => {
  canvas.getContext = mock().context;
  const app = start(
    canvas,
    "bed",
    new URLSearchParams("lagoon&reef=90&relief=Infinity&grain=900"),
  );
  for (const [id, value] of [
    ["Reef", "90"],
    ["Relief", "100"],
    ["Grain", "200"],
  ])
    expect(document.querySelector<HTMLInputElement>("#" + id)!.value).toBe(
      value,
    );
  app.dispose();
});
it("paints before initialization and keeps the loader until the first fence retires", () => {
  document.body.insertAdjacentHTML(
    "beforeend",
    '<div id="loading"><span id="stage"></span></div>',
  );
  const loader = document.getElementById("loading")!;
  const { gl, context } = mock();
  canvas.getContext = context;
  const app = start(canvas, "bed", new URLSearchParams("safe&quality=low"));
  tick(1);
  expect(context).not.toHaveBeenCalled();
  tick(2);
  expect(loader.textContent).toContain("seabed");
  image.dispatchEvent(new Event("load"));
  expect(loader.textContent).toContain("first frame");
  tick(3);
  gl.clientWaitSync.mockReturnValueOnce(gl.TIMEOUT_EXPIRED);
  tick(4);
  expect(loader.classList.contains("done")).toBe(false);
  tick(5);
  expect(loader.classList.contains("done")).toBe(true);
  app.dispose();
});
it("skips the loader for deterministic frames", () => {
  document.body.insertAdjacentHTML("beforeend", '<div id="loading"></div>');
  canvas.getContext = mock().context;
  const app = start(canvas, "bed", new URLSearchParams("t=0&noglare"));
  expect(document.getElementById("loading")!.hidden).toBe(true);
  app.dispose();
});
it.each([true, false])(
  "polls Full without synchronous validation until ready (link success: %s)",
  (success) => {
    const { gl, context } = mock();
    canvas.getContext = context;
    gl.getExtension.mockImplementation((name) =>
      name === "KHR_parallel_shader_compile"
        ? { COMPLETION_STATUS_KHR: 777 }
        : {},
    );
    const app = start(
      canvas,
      "bed",
      new URLSearchParams("full&quality=low&shore=0"),
    );
    image.dispatchEvent(new Event("load"));
    gl.getShaderParameter.mockClear();
    gl.getProgramParameter.mockClear();
    gl.getActiveUniform.mockClear();
    tick(0);
    gl.getProgramParameter.mockReturnValueOnce(0);
    tick(16);
    expect(gl.drawArrays).not.toHaveBeenCalled();
    expect(gl.getShaderParameter).not.toHaveBeenCalled();
    expect(gl.getActiveUniform).not.toHaveBeenCalled();
    expect(gl.getProgramParameter.mock.calls).toEqual([
      [expect.anything(), 777],
    ]);
    expect(document.getElementById("activeShader")!.textContent).toContain(
      "Preparing Full",
    );
    const input = document.querySelector<HTMLInputElement>("#density")!;
    input.value = "123";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(app.state.density).toBe(1.23);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    gl.getProgramParameter
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(Number(success));
    tick(32);
    expect(gl.drawArrays).toHaveBeenCalled();
    expect(document.getElementById("activeShader")!.textContent).toBe(
      success ? "Active: full" : "Active: safe",
    );
    app.dispose();
    expect(gl.deleteProgram.mock.calls.length).toBe(
      gl.createProgram.mock.calls.length,
    );
  },
);
it.each(["failed", "error", "messageerror", "transfer"])(
  "bounds worker requests and restores Safe on worker %s",
  (kind) => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<script type="text/plain" id="workerSource">bundle</script>',
    );
    const worker = Object.assign(new EventTarget(), {
      terminate: vi.fn(),
      postMessage: vi.fn(),
    });
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          return worker;
        }
      },
    );
    vi.stubGlobal("OffscreenCanvas", class {});
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, {
        createObjectURL: vi.fn(() => "blob:test"),
        revokeObjectURL: vi.fn(),
      }),
    );
    const transferFromImageBitmap = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      canvas,
      transferFromImageBitmap,
    } as ImageBitmapRenderingContext);
    const { context } = mock();
    canvas.getContext = context;
    const app = start(
      canvas,
      "bed",
      new URLSearchParams("full&quality=low&debug"),
    );
    const reply = (type: string, payload = {}) =>
      worker.dispatchEvent(
        new MessageEvent("message", { data: { type, ...payload } }),
      );
    expect(context).not.toHaveBeenCalled();
    reply("status", { message: "Active: full", rocks: true });
    reply("ready");
    tick(0);
    tick(10);
    tick(20);
    expect(worker.postMessage).toHaveBeenCalledTimes(2);
    reply("stats", { data: [16, 200, 150, 0.5] });
    reply("sound", { data: {} });
    reply("frame", { bitmap: { width: 200, height: 150 } });
    tick(30);
    expect(worker.postMessage).toHaveBeenCalledTimes(3);
    reply("frame", { bitmap: { width: 200, height: 150 } });
    expect(transferFromImageBitmap).toHaveBeenCalledTimes(2);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    if (kind === "transfer") {
      const close = vi.fn();
      transferFromImageBitmap.mockImplementationOnce(() => {
        throw Error("lost");
      });
      reply("frame", { bitmap: { width: 200, height: 150, close } });
      expect(close).toHaveBeenCalledOnce();
    } else if (kind !== "failed") worker.dispatchEvent(new Event(kind));
    else reply("failed", { message: "lost" });
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(document.querySelector("[data-renderer]")).toBeNull();
    expect(context).toHaveBeenCalledOnce();
    expect(document.getElementById("activeShader")!.textContent).toBe(
      "Active: safe",
    );
    app.dispose();
  },
);
it("changes the live cap without rebuilding and keeps Auto detail at 30 fps", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  const query = new URLSearchParams("lagoon&noglare&debug");
  const app = start(canvas, "bed", query);
  image.dispatchEvent(new Event("load"));
  const width = canvas.width;
  const limit = document.querySelector<HTMLSelectElement>("#fps")!;
  limit.value = "30";
  limit.dispatchEvent(new Event("change"));
  expect(query.get("fps")).toBe("30");
  for (let i = 0; i <= 240; i++) tick((i * 1000) / 60);
  expect(gl.fenceSync).toHaveBeenCalledTimes(121);
  expect(canvas.width).toBeGreaterThan(width);
  expect(context).toHaveBeenCalledOnce();
  expect(document.querySelector("#dbg")!.textContent).toContain(
    "Main · 30 FPS",
  );
  expect(document.querySelector("#dbg")!.textContent).toContain("P95 33.3 ms");
  limit.value = "0";
  limit.dispatchEvent(new Event("change"));
  expect(query.has("fps")).toBe(false);
  app.dispose();
});
it("balances actual GL handles across 20 Full/Lagoon/Safe cycles", () => {
  const { context, gl } = mock();
  canvas.getContext = context;
  const app = start(
    canvas,
    "bed",
    new URLSearchParams("full&main&quality=low&debug"),
  );
  const shader = document.querySelector<HTMLSelectElement>("#shader")!;
  let time = 0;
  for (let i = 0; i < 20; i++)
    for (const mode of ["lagoon", "safe", "full"]) {
      shader.value = mode;
      document.getElementById("apply")!.click();
      image.dispatchEvent(new Event("load"));
      tick((time += 17));
      expect(document.getElementById("err")!.textContent).toBe("");
    }
  app.dispose();
  expect(gl.fenceSync.mock.calls.length).toBeGreaterThanOrEqual(60);
  for (const [create, remove] of [
    [gl.createBuffer, gl.deleteBuffer],
    [gl.createVertexArray, gl.deleteVertexArray],
    [gl.createFramebuffer, gl.deleteFramebuffer],
    [gl.createTexture, gl.deleteTexture],
    [gl.createProgram, gl.deleteProgram],
    [gl.createShader, gl.deleteShader],
    [gl.fenceSync, gl.deleteSync],
  ] as const) {
    const handles = new Set<unknown>(create.mock.results.map((r) => r.value));
    for (const call of remove.mock.calls)
      expect(handles.delete((call as unknown[])[0])).toBe(true);
    expect(handles.size).toBe(0);
  }
});
it.each([false, true])(
  "allocates hybrid once and survives mesh allocation failure: %s",
  (fail) => {
    const { gl, context } = mock();
    canvas.getContext = context;
    const app = start(
      canvas,
      "bed",
      new URLSearchParams("full&hybrid&quality=low&boulders=95"),
    );
    image.dispatchEvent(new Event("load"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    if (fail)
      gl.drawBuffers.mockImplementationOnce(() => {
        throw Error("target");
      });
    tick(0);
    tick(17);
    expect(gl.drawBuffers).toHaveBeenCalledOnce();
    expect(gl.drawElements.mock.calls.length > 0).toBe(!fail);
    expect(warn.mock.calls.length).toBe(Number(fail));
    app.dispose();
    expect(gl.deleteTexture.mock.calls.length).toBe(
      gl.createTexture.mock.calls.length,
    );
  },
);

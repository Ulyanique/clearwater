import { it, expect, vi, afterEach } from "vitest";
import type { Frame, Settings } from "../../src/app/engine";
import { workerRenderer } from "../../src/app/worker";
import { mock } from "../mockGL";
import { cameraBasis, sceneState } from "../../src";
import { fronts } from "../../src/simulation/weather";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const config: Settings = {
  mode: "full",
  dpr: 1,
  width: 320,
  height: 240,
  shore: 0,
  vegetation: 0,
  query: "quality=low&debug",
};
function setup() {
  const { gl, context } = mock();
  const bitmap = {};
  const canvas = Object.assign(new EventTarget(), {
    getContext: context,
    transferToImageBitmap: () => bitmap,
  });
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      constructor() {
        return canvas;
      }
    },
  );
  vi.stubGlobal("fetch", async () => ({ blob: () => ({}) }));
  vi.stubGlobal("createImageBitmap", async () => ({ close: vi.fn() }));
  return { gl, canvas, bitmap };
}
it("worker retries unfinished links and transfers one completed frame", async () => {
  vi.useFakeTimers();
  const { gl, bitmap, canvas } = setup();
  gl.getExtension.mockImplementation((name) =>
    name === "KHR_parallel_shader_compile"
      ? { COMPLETION_STATUS_KHR: 777 }
      : name === "EXT_disjoint_timer_query_webgl2"
        ? null
        : {},
  );
  const send = vi.fn();
  const receive = workerRenderer(send);
  await receive({ config, bed: "bed" });
  expect(send).toHaveBeenCalledWith({ type: "ready" });
  const frame: Frame = {
    sky: null,
    burst: 0,
    offset: { x: 0, z: 0 },
    fov: 1,
    state: {
      ...sceneState({
        density: 100,
        azimuth: 30,
        elevation: 45,
        exposure: 100,
      }),
      weather: fronts.clear,
      shore: 0,
      vegetation: 0,
      waves: 1,
      speed: 1,
      boulders: 0,
      seabed: "sand",
      leaves: 0,
      bubbles: 0,
      rays: 0,
      grass: 0,
      particles: 1,
      draw: false,
      tint: 0,
      clouds: 0,
      caustic: 1,
      bloom: 1,
      strength: 1,
    },
    basis: cameraBasis(
      { yaw: 0, pitch: -0.7, h: 1.55, vy: 0, vp: 0 },
      1,
      false,
    ),
    t: 1,
    dt: 0.016,
    seconds: 0.016,
    workSeconds: 0.016,
    width: 320,
    height: 240,
  };
  gl.clientWaitSync.mockReturnValueOnce(gl.TIMEOUT_EXPIRED);
  await receive({ frame });
  expect(gl.drawArrays).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  expect(send).toHaveBeenCalledWith({ type: "frame", bitmap }, [bitmap]);
  for (let i = 0; i < 16; i++) await receive({ frame });
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "stats" }));
  canvas.dispatchEvent(new Event("webglcontextlost"));
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({ type: "failed" }),
  );
});
it("reports failed worker initialization and invalid frame requests", async () => {
  const { gl } = setup();
  gl.createProgram.mockReturnValueOnce(null as never);
  const send = vi.fn();
  const receive = workerRenderer(send);
  await receive({ config, bed: "bed" });
  await receive({ frame: {} as Frame });
  expect(send).toHaveBeenCalledTimes(2);
});
it("wires up the standalone worker entry point", async () => {
  setup();
  const postMessage = vi.fn();
  const scope = { postMessage, onmessage: vi.fn() };
  vi.stubGlobal("self", scope);
  await import("../../src/workerEntry");
  scope.onmessage({ data: { config, bed: "bed" } });
  await vi.waitFor(() =>
    expect(postMessage).toHaveBeenCalledWith(
      { type: "ready" },
      { transfer: [] },
    ),
  );
});

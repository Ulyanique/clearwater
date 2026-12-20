import { expect, it, vi } from "vitest";
import { createProfiler, textureBytes } from "../../src/performance/profiler";
import { mock } from "../mockGL";
import { createDevice, createPost } from "../../src";
import { resourceScope } from "../../src/webgl/resources";
function timer() {
  const gl = {
    getExtension: () => ({ TIME_ELAPSED_EXT: 10, GPU_DISJOINT_EXT: 11 }),
    getParameter: vi.fn(() => false),
    QUERY_RESULT_AVAILABLE: 1,
    QUERY_RESULT: 2,
    createQuery: vi.fn().mockImplementation(() => ({})),
    beginQuery: vi.fn(),
    endQuery: vi.fn(),
    deleteQuery: vi.fn(),
    getQueryParameter: vi.fn((_q: unknown, key: number): boolean | number =>
      key === 1 ? true : 1250000,
    ),
  };
  const profiler = createProfiler(gl as unknown as WebGL2RenderingContext);
  return { gl, profiler };
}
it("collects GPU samples asynchronously and reports milliseconds", () => {
  const { gl, profiler: p } = timer();
  p.begin();
  p.pass("Water");
  p.pass("Bloom");
  p.finish();
  expect(gl.endQuery).toHaveBeenCalledTimes(2);
  expect(p.report()).not.toContain("1.25");
  p.begin();
  expect(p.report()).toMatch(/Water\s+1.25 ms/);
  expect(gl.deleteQuery).toHaveBeenCalledTimes(2);
  p.pass("Water");
  expect(gl.createQuery).toHaveBeenCalledTimes(2);
});
it("bounds outstanding measurements and rejects disjoint samples", () => {
  const { gl, profiler: p } = timer();
  gl.getQueryParameter.mockReturnValue(false);
  p.begin();
  p.pass("Glare");
  p.finish();
  for (let i = 0; i < 21; i++) {
    p.begin();
    p.pass("Water");
    p.finish();
  }
  expect(gl.createQuery).toHaveBeenCalledOnce();
  expect(gl.getQueryParameter.mock.calls.every(([, key]) => key === 1)).toBe(
    true,
  );
  gl.getParameter.mockReturnValue(true);
  p.begin();
  expect(gl.deleteQuery).toHaveBeenCalledOnce();
  expect(p.report()).not.toContain(" ms");
});
it("tolerates failed allocations and frees an interrupted query", () => {
  const { gl, profiler: p } = timer();
  gl.createQuery.mockReturnValueOnce(null);
  p.begin();
  p.pass("Ocean FFT");
  p.pass("Ripples");
  p.dispose();
  expect(gl.beginQuery).toHaveBeenCalledOnce();
  expect(gl.endQuery).toHaveBeenCalledOnce();
  expect(gl.deleteQuery).toHaveBeenCalledOnce();
});
it("counts non-square mip levels down to one texel", () =>
  expect(textureBytes(8, 2, 4, 4)).toBe((16 + 4 + 2 + 1) * 4));
it("tracks live textures and removes released resources on resize and rollback", () => {
  const { context, gl } = mock();
  const device = createDevice(
    { getContext: context } as unknown as HTMLCanvasElement,
    false,
    true,
  );
  const p = device.profiler!;
  const scope = resourceScope(device);
  scope.tex(256, 256, gl.RGBA32F);
  expect(p.report()).toContain("1 textures · ~1.0 MiB");
  const post = createPost(device, vi.fn(), false, null);
  post.resize(320, 240);
  post.resize(160, 120);
  expect(p.textures.size).toBe(8);
  gl.checkFramebufferStatus.mockReturnValueOnce(0);
  expect(() => post.resize(64, 64)).toThrow();
  expect(p.textures.size).toBe(8);
  post.dispose();
  scope.dispose();
  expect(p.textures.size).toBe(0);
});
import { qualityPlan } from "../../src/performance/quality";
it.each([
  ["low", 0.5],
  ["medium", 0.72],
  ["high", 0.9],
  ["ultra", 1],
  ["custom&scale=0.65", 0.65],
] as const)("locks %s resolution", (quality, scale) => {
  expect(
    qualityPlan(new URLSearchParams("quality=" + quality), false, 2),
  ).toEqual({ scale, adaptive: false, glare: quality !== "low" });
});
it("falls back to auto for invalid profiles and respects fixed screenshots", () => {
  const query = new URLSearchParams("quality=custom&scale=Infinity&noglare");
  expect(qualityPlan(query, false, 2)).toEqual({
    scale: 0.72,
    adaptive: true,
    glare: false,
  });
  expect(qualityPlan(query, true, 1)).toEqual({
    scale: 1,
    adaptive: false,
    glare: false,
  });
});
it("balances 50 post resizes and failed texture setup without masking leaks at disposal", () => {
  const { context, gl } = mock();
  const device = createDevice(
    { getContext: context } as unknown as HTMLCanvasElement,
    false,
    true,
  );
  const tracker = device.tracker!;
  const post = createPost(device, vi.fn(), false, null);
  for (let i = 0; i < 50; i++) {
    post.resize(320 + i, 200 + i);
    expect(tracker.snapshot().objects.framebuffers.live).toBe(7);
  }
  const peak = tracker.snapshot();
  expect(peak.peakTextureBytes).toBeGreaterThan(peak.textureBytes);
  gl.texStorage2D.mockImplementationOnce(() => {
    throw Error("allocation failed");
  });
  expect(() => device.tex(16, 16, gl.RGBA32F)).toThrow("allocation failed");
  post.dispose();
  post.dispose();
  device.profiler!.dispose();
  const end = tracker.snapshot();
  expect(end.textureBytes).toBe(0);
  expect(peak.objects.textures.live).toBe(7);
  for (const item of Object.values(end.objects)) {
    expect(item.live).toBe(0);
    expect(item.created).toBe(item.deleted);
  }
});

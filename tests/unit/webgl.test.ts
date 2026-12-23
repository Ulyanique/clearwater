import { createPost } from "../../src";
import { createCaustics } from "../../src";
import { expect, it, vi } from "vitest";
import { createRipples, createOcean } from "../../src";
import { mock } from "../mockGL";
it("requires WebGL2 and float targets; prefers full precision", () => {
  const { gl, context, open } = mock();
  context.mockReturnValueOnce(null);
  expect(open).toThrow(/WebGL2/);
  expect(open().FFT_FMT).toBe(32);
  gl.getExtension.mockReturnValueOnce(null);
  expect(open().FFT_FMT).toBe(16);
  gl.getExtension.mockReturnValue(null);
  expect(open).toThrow(/floating-point/);
});
it("normalizes uniform arrays and frees both shader objects after linking", () => {
  const { gl, open } = mock();
  const { u } = open().prog("v", "f", "water");
  expect(u.samples).toBe(42);
  expect(gl.deleteShader).toHaveBeenCalledTimes(2);
  expect(gl.detachShader).toHaveBeenCalledTimes(2);
  expect(gl.deleteProgram).not.toHaveBeenCalled();
});
it.each([
  "createProgram",
  "createShader",
  "getActiveUniform",
  "getProgramParameter",
] as const)("handles %s failure", (key) => {
  const { gl, open } = mock();
  gl[key].mockImplementationOnce(() => {
    return null as never;
  });
  expect(() => open().prog("v", "f", "water")).toThrow(/water/);
  expect(gl.deleteProgram).toHaveBeenCalledTimes(
    key === "createProgram" ? 0 : 1,
  );
});
it.each([
  ["ERROR: 0:2", "2  broken"],
  [null, "Compilation failed"],
])("reports fragment diagnostics %s", (log, expected) => {
  const { gl, open } = mock();
  gl.getShaderParameter.mockReturnValueOnce(true).mockReturnValueOnce(false);
  gl.getShaderInfoLog.mockReturnValue(log);
  expect(() => open().prog("v", "line\nbroken", "water")).toThrow(expected!);
  expect(gl.deleteShader).toHaveBeenCalledTimes(2);
  expect(gl.deleteProgram).toHaveBeenCalledOnce();
});
it("allocates mip levels, clamps anisotropy and switches viewport", () => {
  const { gl, open } = mock();
  const dev = open();
  const r = dev.rt(8, 16, 32, { mip: true, aniso: 16 });
  expect(gl.texStorage2D.mock.calls[0].slice(1)).toEqual([5, 32, 8, 16]);
  expect(gl.texParameterf.mock.calls[0][2]).toBe(4);
  dev.bindT(2, r.t);
  expect(gl.activeTexture).toHaveBeenCalledWith(12);
  dev.target(r);
  dev.target(null);
  expect(gl.viewport.mock.calls).toEqual([
    [0, 0, 8, 16],
    [0, 0, 320, 240],
  ]);
  dev.release(r);
  expect(gl.deleteFramebuffer).toHaveBeenCalledWith(r.fb);
  expect(gl.deleteTexture).toHaveBeenCalledWith(r.t);
});
it("releases partial targets on allocation and completeness errors", () => {
  const { gl, open } = mock();
  const allocate = () => open().rt(8, 8, 32);
  gl.createTexture.mockReturnValueOnce(null as never);
  expect(allocate).toThrow(/texture/);
  gl.createFramebuffer.mockReturnValueOnce(null as never);
  expect(allocate).toThrow(/allocate framebuffer/);
  gl.checkFramebufferStatus.mockReturnValueOnce(0);
  expect(allocate).toThrow(/Incomplete framebuffer/);
  expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
  expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(2);
});
it("runs two eight-stage transforms and releases the ocean exactly once", () => {
  const { gl, open } = mock();
  const draw = vi.fn();
  const ocean = createOcean(open(), draw);
  ocean.runFFT(5);
  expect(draw).toHaveBeenCalledTimes(18);
  const passes = gl.uniform1i.mock.calls.slice(2, -1).map((call) => call[1]);
  expect(passes).toEqual(
    [1, 0].flatMap((axis) =>
      Array.from({ length: 8 }, (_, i) => [2 ** i, axis]).flat(),
    ),
  );
  expect(gl.generateMipmap).toHaveBeenCalledOnce();
  ocean.dispose();
  ocean.dispose();
  expect(gl.deleteTexture).toHaveBeenCalledTimes(4);
  expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(3);
  expect(gl.deleteProgram).toHaveBeenCalledTimes(3);
});
it("rolls back ocean allocations on shader failure", () => {
  const { gl, open } = mock();
  gl.getShaderParameter.mockReturnValueOnce(false);
  expect(() => createOcean(open(), vi.fn())).toThrow(/spectrum/);
  expect(gl.deleteTexture).toHaveBeenCalledTimes(4);
  expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(3);
});
it("alternates ripple buffers, sleeps after 900 steps and resumes on consecutive taps", () => {
  const { gl, open } = mock();
  const draw = vi.fn();
  const r = createRipples(open(), draw);
  const view = { pos: [0, 1, 0], f: [0, -1, 0] as [number, number, number] };
  expect(gl.clear).toHaveBeenCalledTimes(3);
  r.step(view, null);
  expect(draw).not.toHaveBeenCalled();
  r.step(view, [0.5, 0.5, 0.022, 0.07]);
  for (let i = 1; i < 900; i++) r.step(view, null);
  expect(draw).toHaveBeenCalledTimes(1800);
  expect(gl.bindTexture.mock.calls[3][1]).not.toBe(
    gl.bindTexture.mock.calls[5][1],
  );
  view.pos[0] = 7;
  r.step(view, null);
  expect(r.center[0]).toBe(7);
  expect(draw).toHaveBeenCalledTimes(1800);
  r.step(view, null, 0.5);
  expect(draw).toHaveBeenCalledTimes(1802);
  const drop = [0.5, 0.5, 0.022, 0.07];
  r.step(view, drop);
  r.step(view, drop);
  expect(draw).toHaveBeenCalledTimes(1806);
  expect(gl.uniform4f.mock.calls.at(-1)?.slice(1)).toEqual(drop);
  r.dispose();
  r.dispose();
  expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(3);
  expect(gl.deleteProgram).toHaveBeenCalledTimes(2);
});
it("rolls back ripple targets when initialization fails", () => {
  const { gl, open } = mock();
  gl.getShaderParameter.mockReturnValueOnce(false);
  expect(() => createRipples(open(), vi.fn())).toThrow(/ripple/);
  expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
});
it("renders additive RGB dispersion and restores state even on draw failure", () => {
  const { gl, open } = mock();
  const pass = createCaustics(open(), 4.6, 1.6);
  pass.render([0, 1, 0], {});
  expect(gl.colorMask.mock.calls).toEqual([
    [true, false, false, false],
    [false, true, false, false],
    [false, false, true, false],
    [true, true, true, true],
  ]);
  expect(gl.uniform1f.mock.calls.slice(-3).map((c) => c[1])).toEqual([
    1.3315, 1.3335, 1.3365,
  ]);
  expect(gl.drawElementsInstanced).toHaveBeenCalledTimes(3);
  expect(gl.drawElementsInstanced.mock.calls[0][4]).toBe(4);
  gl.drawElementsInstanced.mockImplementationOnce(() => {
    throw Error("draw");
  });
  expect(() => pass.render([0, 1, 0], {})).toThrow("draw");
  expect(gl.colorMask).toHaveBeenLastCalledWith(true, true, true, true);
  expect(gl.bindVertexArray).toHaveBeenLastCalledWith(null);
  expect(gl.disable).toHaveBeenCalledTimes(2);
  pass.dispose();
  expect(gl.deleteBuffer).toHaveBeenCalledTimes(2);
  expect(gl.deleteVertexArray).toHaveBeenCalledOnce();
});
it.each(["createBuffer", "createVertexArray"] as const)(
  "releases caustics target after %s failure",
  (key) => {
    const { gl, open } = mock();
    gl[key].mockReturnValueOnce(null);
    expect(() => createCaustics(open(), 4.6, 1.6)).toThrow(/allocate/);
    expect(gl.deleteFramebuffer).toHaveBeenCalledOnce();
    expect(gl.deleteTexture).toHaveBeenCalledOnce();
  },
);
it.each(["nopost", "caus", null])(
  "falls back to a black glare target without float support: %s",
  (view) => {
    const { gl, open } = mock();
    gl.getExtension.mockReturnValueOnce(null);
    const draw = vi.fn();
    const pipeline = createPost(open(), draw, true, view);
    expect(() => pipeline.post(0, 1, {}, 1)).toThrow(/Resize/);
    pipeline.resize(1, 1);
    pipeline.post(0, 1, {}, 1);
    expect(draw).toHaveBeenCalledTimes(view === null ? 9 : 1);
    expect(gl.clear).toHaveBeenCalledOnce();
    expect(gl.texSubImage2D).not.toHaveBeenCalled();
    pipeline.dispose();
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(view === null ? 7 : 2);
  },
);
it("reuses glare until refresh, resizing forces a new pass", () => {
  const { gl, open } = mock();
  const draw = vi.fn();
  const pipeline = createPost(open(), draw, true, "glare");
  pipeline.resize(320, 180);
  pipeline.post(1, 1, {}, 3);
  const count = draw.mock.calls.length;
  expect(count).toBeGreaterThan(70);
  pipeline.post(2, 1, {}, 3);
  expect(draw).toHaveBeenCalledTimes(count + 1);
  pipeline.resize(180, 320);
  pipeline.post(3, 1, {}, 3);
  expect(draw).toHaveBeenCalledTimes(count * 2 + 1);
  pipeline.dispose();
  expect(gl.deleteTexture).toHaveBeenCalledTimes(16);
});
it("rolls back a failed resize and keeps the old targets usable", () => {
  const { gl, open } = mock();
  const pipeline = createPost(open(), vi.fn(), false, null);
  pipeline.resize(100, 80);
  gl.checkFramebufferStatus.mockReturnValueOnce(3).mockReturnValueOnce(0);
  expect(() => pipeline.resize(300, 200)).toThrow(/Incomplete/);
  expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
  pipeline.post(1, 1, {}, 1);
  expect(gl.uniform2f.mock.calls.at(-1)?.slice(1)).toEqual([100, 80]);
  pipeline.dispose();
});
it("cleans up program allocations on post initialization failure", () => {
  const { gl, open } = mock();
  gl.getShaderParameter.mockReturnValueOnce(false);
  expect(() => createPost(open(), vi.fn(), true, null)).toThrow(/bright/);
  expect(gl.deleteProgram).toHaveBeenCalledOnce();
});
it("invalidates cached obstacle depths when terrain changes but not on texel shifts", () => {
  const { gl, open } = mock();
  gl.getActiveUniform.mockReturnValue({ name: "uReuseDepth" });
  const r = createRipples(open(), vi.fn());
  const view = { pos: [0, 1, 0], f: [0, -1, 0] as [number, number, number] };
  const coast = { bed: 0, shore: 0, boulders: 0.8, surface: {}, length: 4.6 };
  for (const change of [
    {},
    {},
    { shore: 0.4 },
    { boulders: 0.9 },
    { bed: 2 },
    {},
  ]) {
    view.pos[0] += 0.1;
    r.step(view, null, 0, null, Object.assign(coast, change));
  }
  expect(
    gl.uniform1i.mock.calls.filter(([u]) => u === 42).map(([, v]) => v),
  ).toEqual([0, 1, 0, 0, 0, 1]);
  r.dispose();
});
it("reuses only identical resolved surfaces and ignores drift for flat water", () => {
  const { open } = mock();
  const draw = vi.fn();
  const ocean = createOcean(open(), draw);
  ocean.runFFT(1);
  ocean.runFFT(1);
  expect(ocean.revision).toBe(1);
  ocean.runFFT(2);
  ocean.runFFT(2, 1, { x: 1, z: 0 });
  ocean.runFFT(2, 1, { x: 1, z: 1 });
  ocean.runFFT(2, 0);
  ocean.runFFT(3, 0, { x: 1, z: 1 });
  expect(ocean.revision).toBe(5);
  expect(draw).toHaveBeenCalledTimes(90);
  ocean.dispose();
});
it("invalidates cached RGB on light, surface, version and interrupted draw", () => {
  const { open, gl } = mock();
  const pass = createCaustics(open(), 4.6, 1.6);
  const sun: [number, number, number] = [0, 1, 0];
  const t = {};
  pass.render(sun, t, 1);
  pass.render([...sun], t, 1);
  expect(gl.drawElementsInstanced).toHaveBeenCalledTimes(3);
  sun[2] = 0.1;
  pass.render(sun, t, 1);
  pass.render(sun, t, 2);
  pass.render(sun, {}, 2);
  pass.render(sun, t);
  pass.render(sun, t);
  pass.render(sun, t, 2);
  expect(gl.drawElementsInstanced).toHaveBeenCalledTimes(21);
  gl.drawElementsInstanced.mockImplementationOnce(() => {
    throw Error("draw");
  });
  expect(() => pass.render(sun, t, 3)).toThrow();
  pass.render(sun, t, 2);
  expect(gl.drawElementsInstanced).toHaveBeenCalledTimes(25);
  pass.dispose();
});

import { test, expect } from "@playwright/test";
// Exercise the production fragment shader without the expensive ocean or
// tone mapping. Float readback distinguishes a reflecting wall from a sink.
test("GPU shoal: no flux through rock, slower shallow waves and fading foam", async ({
  page,
}) => {
  await page.goto(
    new URL("../../index.html?t=1&frames=1&quality=low", import.meta.url).href,
  );
  const result = await page.evaluate(() => {
    const [vs, fs] = (
      window as Window &
        typeof globalThis & { Clearwater: typeof import("../../src") }
    ).Clearwater.shaders.ripple;
    const gl = document.createElement("canvas").getContext("webgl2")!;
    if (!gl.getExtension("EXT_color_buffer_float"))
      throw Error("Float target unavailable");
    function compile(sourceFS: string) {
      const prog = gl.createProgram();
      for (const [type, source] of [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, sourceFS],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(prog, shader);
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(prog) ?? "link failed");
      return prog;
    }
    const prog = compile(fs);
    gl.useProgram(prog);
    const uniform = (name: string) => gl.getUniformLocation(prog, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const n = 96;
    gl.viewport(0, 0, n, n);
    gl.uniform2f(uniform("uCenter"), -1.12, -2.8);
    gl.uniform1f(uniform("uSize"), 4);
    gl.uniform1f(uniform("uBoulders"), 1);
    gl.uniform1f(uniform("uL"), 4.6);
    gl.uniform1i(uniform("uSurf"), 1);
    function texture() {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, n);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return tex;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture(),
      0,
    );
    texture();
    gl.activeTexture(gl.TEXTURE1);
    texture();
    const empty = new Float32Array(n * n * 4);
    function step(field: Float32Array, surf = empty) {
      for (const [unit, pixels] of [field, surf].entries()) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          n,
          n,
          gl.RGBA,
          gl.FLOAT,
          pixels,
        );
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const out = new Float32Array(empty.length);
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, out);
      return out;
    }
    const mask = step(empty);
    // Compare a shifted cached window to a full recomputation, including
    // the newly exposed strip where sampling the old edge would be wrong.
    gl.uniform2f(uniform("uShift"), 8 / n, 0);
    gl.uniform2f(uniform("uCenter"), -1.12 + (8 * 4) / n, -2.8);
    const fresh = step(mask);
    gl.uniform1i(uniform("uReuseDepth"), 1);
    const reused = step(mask);
    const depthError = reused.reduce(
      (max, value, i) =>
        i % 4 === 2 ? Math.max(max, Math.abs(value - fresh[i])) : max,
      0,
    );
    gl.uniform1i(uniform("uReuseDepth"), 0);
    gl.uniform2f(uniform("uShift"), 0, 0);
    gl.uniform2f(uniform("uCenter"), -1.12, -2.8);
    const center = 4 * (48 * n + 48);
    // A constant elevation on all wet cells must not drain into the dry side.
    const pool = mask.slice();
    let edge = 0;
    for (let i = 0; i < pool.length; i += 4) {
      if (pool[i + 2] > 0) {
        pool[i] = 0.03;
        if (mask[i + 6] < 0 && Math.floor(i / 4 / n) === 48) edge = i;
      }
    }
    if (!edge) throw Error("No rocky shore detected");
    const reflected = step(pool);
    const sink = pool.slice();
    sink[edge + 6] = 1.2;
    const absorbing = step(sink);
    // Hold the input impulse constant; only the column depth changes.
    const perturb = (depth: number) => {
      const field = mask.slice();
      for (let i = 2; i < field.length; i += 4) field[i] = depth;
      field[edge] = 0.05;
      return step(field)[edge - 4 + 1];
    };
    const deep = perturb(1.2),
      shallow = perturb(0.3);
    const crest = empty.slice();
    for (let i = 1; i < crest.length; i += 4) crest[i] = 0.35;
    const froth = step(mask, crest);
    const faded = step(froth);
    gl.uniform4f(uniform("uDrop"), 0.5, 0.5, 0.04, 0.07);
    gl.uniform2f(uniform("uFrom"), 0.5, 0.5);
    const dry = step(mask);
    gl.uniform1f(uniform("uBoulders"), 0);
    gl.uniform1f(uniform("uShore"), 1);
    gl.uniform2f(uniform("uCenter"), 1.5, -2);
    const beach = step(empty);
    gl.uniform2f(uniform("uCenter"), 0, 0);
    const sea = step(empty);
    // Compare the vertical solver to the general clipped ray on the same GPU.
    const compare = compile(
      fs.slice(0, fs.indexOf("void main(){")) +
        `
    void main(){
      vec2 p=(vUv-.5)*7.+vec2(0.,-3.);
      float path=7.;vec3 normal;
      traceStones(vec3(p.x,1.,p.y),vec3(0.,-1.,0.),path,normal);
      o=vec4(stoneDepth(p,6.),path-1.,0.,1.);
    }`,
    );
    gl.useProgram(compare);
    let columnError = 0,
      hits = 0;
    for (const growth of [0.05, 0.4, 0.75, 1]) {
      gl.uniform1f(gl.getUniformLocation(compare, "uBoulders"), growth);
      const values = step(empty);
      for (let i = 0; i < values.length; i += 4) {
        if (values[i] < 6) hits++;
        columnError = Math.max(
          columnError,
          Math.abs(values[i] - values[i + 1]),
        );
      }
    }
    return {
      columnError,
      hits,
      depthError,
      error: gl.getError(),
      beach: beach[center + 2],
      sea: sea[center + 2],
      dryBeach: beach[center],
      depth: mask[center + 2],
      dry: dry[center],
      wallVelocity: reflected[edge + 1],
      sinkVelocity: absorbing[edge + 1],
      deep,
      shallow,
      foam: froth[edge + 3],
      decay: faded[edge + 3],
    };
  });
  expect(result.hits).toBeGreaterThan(1000);
  expect(result.columnError).toBeLessThan(0.001);
  expect(result.depthError).toBeLessThan(0.001);
  expect(result.beach).toBeLessThan(0);
  expect(result.sea).toBeGreaterThan(0);
  expect(result.dryBeach).toBe(0);
  expect(result.error).toBe(0);
  expect(result.depth).toBeLessThan(0);
  expect(result.dry).toBe(0);
  expect(result.wallVelocity).toBe(0);
  expect(result.sinkVelocity).toBeLessThan(0);
  expect(result.deep).toBeGreaterThan(0);
  expect(result.shallow / result.deep).toBeCloseTo(0.25);
  expect(result.foam).toBeGreaterThan(0);
  expect(result.decay).toBeGreaterThan(0);
  expect(result.decay).toBeLessThan(result.foam);
});

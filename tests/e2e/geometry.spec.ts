import { test, expect } from "@playwright/test";
import { buildSync } from "esbuild";
import { cameraBasis } from "../../src/camera";
import type { geometryPass } from "../../src/geometry/pass";
import type { createDevice } from "../../src/webgl/context";

test("perspective mesh distances match Full rays at multiple heights and FOVs", async ({
  page,
}) => {
  const script = buildSync({
    stdin: {
      contents: `export {geometryPass} from './src/geometry/pass';export {createDevice} from './src/webgl/context';export {shoalSource} from './src/shaders/shoal'`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    globalName: "probe",
    write: false,
    loader: { ".vert": "text", ".frag": "text", ".glsl": "text" },
  });
  await page.addScriptTag({ content: script.outputFiles[0].text });
  const cases = [
    [1.55, -0.7, 64],
    [0.35, -0.25, 85],
    [1.55, -0.55, 38, 0.62],
    [-0.5, -0.1, 100],
    [1.55, -0.7, 64, Math.PI],
  ].map(([h, pitch, angle, yaw = 0.12]) => ({
    basis: cameraBasis({ yaw, pitch, h, vy: 0, vp: 0 }, 1, false),
    fov: (angle * Math.PI) / 180,
  }));
  const results = await page.evaluate((cases) => {
    const api = (
      window as typeof window & {
        probe: {
          geometryPass: typeof geometryPass;
          createDevice: typeof createDevice;
          shoalSource: string;
        };
      }
    ).probe;
    const device = api.createDevice(
      document.createElement("canvas"),
      true,
      true,
    );
    const { gl } = device;
    const passes = [
      api.geometryPass(device, 5),
      api.geometryPass(device, "auto"),
    ];
    const w = 240,
      h = 144;
    const ref = device.prog(
      `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`,
      `#version 300 es
precision highp float;precision highp int;
uniform vec3 eye,f,r,u;uniform vec2 scale;out vec4 o;
${api.shoalSource}
void main(){vec2 ndc=gl_FragCoord.xy/vec2(120.,72.)-1.;vec3 d=normalize(f+r*ndc.x*scale.x+u*ndc.y*scale.y);float t=100.;vec3 n;int id=traceStones(eye,d,t,n);o=vec4(id<0?0.:t);}`,
      "reference",
    );
    const target = device.rt(w, h, gl.RGBA32F, { filter: gl.NEAREST });
    function read() {
      const data = new Float32Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, data);
      return data;
    }
    const views = passes.flatMap((pass) =>
      cases.map(({ basis, fov }) => {
        const out = pass.render(w, h, basis, fov, 1);
        device.target(out.color);
        const color = read();
        gl.readBuffer(gl.COLOR_ATTACHMENT1);
        const mesh = read();
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        const draws = pass.draws,
          triangles = pass.triangles;
        const full = pass.render(w, h, basis, fov, 1, false);
        device.target(full.color);
        const rawColor = read();
        gl.readBuffer(gl.COLOR_ATTACHMENT1);
        const rawMesh = read();
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        const identical = color.every(
          (v, i) => v === rawColor[i] && mesh[i] === rawMesh[i],
        );
        device.target(target);
        gl.useProgram(ref.p);
        gl.uniform3fv(ref.u.eye, basis.pos);
        gl.uniform3fv(ref.u.f, basis.f);
        gl.uniform3fv(ref.u.r, basis.r);
        gl.uniform3fv(ref.u.u, basis.u);
        gl.uniform2f(
          ref.u.scale,
          (Math.tan(fov / 2) * w) / h,
          Math.tan(fov / 2),
        );
        gl.uniform1f(ref.u.uBoulders, 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const exact = read();
        const errors = [];
        let mismatch = 0,
          bad = 0;
        for (let i = 0; i < exact.length; i += 4) {
          const t = mesh[i + 3];
          if (exact[i] > 0 !== t > 0) mismatch++;
          else if (t > 0) {
            errors.push(Math.abs(t - exact[i]));
            const norm = Math.hypot(mesh[i], mesh[i + 1], mesh[i + 2]);
            if (!(
              Math.abs(norm - 1) < 0.002 &&
              color[i] > 0 &&
              color[i + 3] >= 1 &&
              color[i + 3] <= 10
            ))
              bad++;
          }
        }
        errors.sort((a, b) => a - b);
        return {
          triangles,
          draws,
          identical,
          hits: errors.length,
          mismatch,
          bad,
          p95: errors[Math.floor(errors.length * 0.95)],
        };
      }),
    );
    for (const pass of passes) pass.dispose();
    device.release(target);
    gl.deleteProgram(ref.p);
    return {
      views,
      error: gl.getError(),
      resources: device.tracker!.snapshot(),
    };
  }, cases);
  console.log(results.views);
  expect(results.views[cases.length].triangles).toBeLessThan(
    results.views[0].triangles,
  );
  expect(results.error).toBe(0);
  for (const item of Object.values(results.resources.objects))
    expect(item.live).toBe(0);
  expect(results.views.some((v) => v.draws < 10)).toBe(true);
  expect(results.views[cases.length - 1].draws).toBe(0);
  expect(results.views[cases.length * 2 - 1].draws).toBe(0);
  for (const [index, view] of results.views.entries()) {
    expect(view.identical).toBe(true);
    if (index === cases.length - 1 || index === cases.length * 2 - 1) {
      expect(view.hits).toBe(0);
      continue;
    }
    expect(view.hits).toBeGreaterThan(1000);
    expect(view.bad).toBe(0);
    expect(view.mismatch / view.hits).toBeLessThan(0.01);
    expect(view.p95).toBeLessThan(0.02);
  }
});

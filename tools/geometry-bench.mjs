import { chromium } from "@playwright/test";
import bundled from "@sparticuz/chromium";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
const script = buildSync({
  stdin: {
    contents: `export {geometryPass} from './src/geometry/pass'; export {createDevice} from './src/webgl/context';export {cameraBasis} from './src/camera';export {shoalSource} from './src/shaders/shoal';export {default as noise} from './src/shaders/common/noise.glsl';export {default as fbm} from './src/shaders/common/fbm.glsl';export {default as granite} from './src/shaders/geometry/granite.glsl';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  globalName: "probe",
  write: false,
  loader: { ".vert": "text", ".frag": "text", ".glsl": "text" },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || (await bundled.executablePath()),
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: script.outputFiles[0].text });
  const rows = await page.evaluate(() => {
    const api = window.probe,
      device = api.createDevice(document.createElement("canvas"), true),
      { gl } = device;
    const ref = device.prog(
      `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`,
      `#version 300 es
precision highp float;precision highp int;
uniform vec3 eye,f,r,u;uniform vec2 scale,size;
layout(location=0)out vec4 color;layout(location=1)out vec4 normalDistance;
${api.noise + api.fbm + api.granite + api.shoalSource}
void main(){vec2 ndc=gl_FragCoord.xy*2./size-1.;vec3 d=normalize(f+r*ndc.x*scale.x+u*ndc.y*scale.y);float t=100.;vec3 n;if(traceStones(eye,d,t,n)<0){color=normalDistance=vec4(0.);return;}vec3 base=granite(eye+t*d,n);color=vec4(base,1.);normalDistance=vec4(n,t);}`,
      "analytic",
    );
    const rows = [],
      pixel = new Float32Array(4);
    for (const level of [4, 5, "auto"]) {
      const pass = api.geometryPass(device, level);
      for (const [w, h] of [
        [240, 144],
        [480, 288],
      ])
        for (const [view, yaw, degrees] of [
          ["wide", 0.12, 64],
          ["side", 0.62, 38],
          ["away", Math.PI, 64],
        ]) {
          const basis = api.cameraBasis(
              { yaw, pitch: -0.55, h: 1.55 },
              0,
              true,
            ),
            fov = (degrees * Math.PI) / 180;
          const samples = { analytic: [], all: [], culled: [] };
          let draws, triangles;
          for (let i = 0; i < 11; i++)
            for (const mode of i % 2
              ? ["analytic", "all", "culled"]
              : ["culled", "all", "analytic"]) {
              const start = performance.now();
              const out = pass.render(
                w,
                h,
                basis,
                fov,
                mode === "analytic" ? 0 : 1,
                mode === "culled",
              );
              device.target(out.color);
              if (mode === "culled") {
                draws = pass.draws;
                triangles = pass.triangles;
              }
              if (mode === "analytic") {
                gl.useProgram(ref.p);
                for (const axis of ["f", "r", "u"])
                  gl.uniform3fv(ref.u[axis], basis[axis]);
                gl.uniform3fv(ref.u.eye, basis.pos);
                gl.uniform2f(ref.u.size, w, h);
                gl.uniform2f(
                  ref.u.scale,
                  (Math.tan(fov / 2) * w) / h,
                  Math.tan(fov / 2),
                );
                gl.uniform1f(ref.u.uBoulders, 1);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
              }
              gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel);
              const ms = performance.now() - start;
              if (gl.getError() !== gl.NO_ERROR || gl.isContextLost())
                throw Error("Geometry benchmark GL error");
              if (i >= 2) samples[mode].push(ms);
            }
          const median = (v) => v.slice().sort((a, b) => a - b)[4];
          rows.push({
            level,
            w,
            h,
            view,
            draws,
            triangles,
            analytic: median(samples.analytic),
            all: median(samples.all),
            culled: median(samples.culled),
            samples,
          });
        }
      pass.dispose();
    }
    gl.deleteProgram(ref.p);
    return rows;
  });
  console.table(rows, [
    "level",
    "w",
    "h",
    "view",
    "draws",
    "triangles",
    "analytic",
    "all",
    "culled",
  ]);
  mkdirSync("test-results", { recursive: true });
  writeFileSync(
    "test-results/geometry.json",
    JSON.stringify(
      {
        browser: browser.version(),
        units: "SwiftShader synchronized ms",
        rows,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

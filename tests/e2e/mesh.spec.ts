import { test, expect } from "@playwright/test";
import { rockMeshes, stoneTransform } from "../../src/geometry/rocks";

test("depth-tested shoal mesh agrees with the production ripple surface", async ({
  page,
}) => {
  const { indices, meshes } = rockMeshes(5);
  await page.goto(
    new URL("../../index.html?t=1&frames=1&quality=low", import.meta.url).href,
  );
  const stats = await page.evaluate(
    ({ triangles, rocks }) => {
      const gl = document.createElement("canvas").getContext("webgl2")!;
      if (!gl.getExtension("EXT_color_buffer_float"))
        throw Error("No float targets");
      const n = 256;
      gl.viewport(0, 0, n, n);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
      for (const [attachment, format] of [
        [gl.COLOR_ATTACHMENT0, gl.RGBA32F],
        [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24],
      ]) {
        const rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, format, n, n);
        gl.framebufferRenderbuffer(
          gl.FRAMEBUFFER,
          attachment,
          gl.RENDERBUFFER,
          rb,
        );
      }
      function program(v: string, f: string) {
        const p = gl.createProgram()!;
        for (const [type, source] of [
          [gl.VERTEX_SHADER, v],
          [gl.FRAGMENT_SHADER, f],
        ] as const) {
          const s = gl.createShader(type)!;
          gl.shaderSource(s, source);
          gl.compileShader(s);
          gl.attachShader(p, s);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
          throw Error(gl.getProgramInfoLog(p) ?? "link");
        gl.useProgram(p);
        return p;
      }
      function positions(data: number[], size: number) {
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
      }
      function read() {
        const values = new Float32Array(n * n * 4);
        gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, values);
        return values;
      }
      const [vs, fs] = (
        window as Window &
          typeof globalThis & { Clearwater: typeof import("../../src") }
      ).Clearwater.shaders.ripple;
      const ref = program(
        vs,
        fs.split("void main(){")[0] +
          `void main(){o=vec4(stoneDepth((vUv-.5)*7.+vec2(0.,-3.),6.));}`,
      );
      gl.uniform1f(gl.getUniformLocation(ref, "uBoulders"), 1);
      positions([-1, -1, 3, -1, -1, 3], 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const expected = read();
      const mesh = program(
        `#version 300 es
layout(location=0) in vec3 position;uniform vec3 center,radius;out float depth;
void main(){vec3 p=center+radius*position;depth=-p.y;gl_Position=vec4((p.xz+vec2(0.,3.))/3.5,depth/6.,1.);}`,
        `#version 300 es
precision highp float;in float depth;out vec4 o;void main(){o=vec4(depth);}`,
      );
      gl.clearColor(6, 6, 6, 6);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(triangles),
        gl.STATIC_DRAW,
      );
      for (const rock of rocks) {
        positions(rock.positions, 3);
        gl.uniform3fv(gl.getUniformLocation(mesh, "center"), rock.center);
        gl.uniform3fv(gl.getUniformLocation(mesh, "radius"), rock.radius);
        gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
      }
      const actual = read(),
        errors = [];
      let silhouette = 0,
        hits = 0;
      for (let i = 0; i < expected.length; i += 4) {
        if (expected[i] < 6) hits++;
        if (expected[i] < 6 !== actual[i] < 6) silhouette++;
        else if (expected[i] < 6)
          errors.push(Math.abs(actual[i] - expected[i]));
      }
      errors.sort((a, b) => a - b);
      return {
        hits,
        silhouette,
        p95: errors[Math.floor(0.95 * errors.length)],
        p99: errors[Math.floor(0.99 * errors.length)],
        error: gl.getError(),
      };
    },
    {
      triangles: Array.from(indices),
      rocks: meshes.map(({ positions }, i) => ({
        ...stoneTransform(i, 1),
        positions: Array.from(positions),
      })),
    },
  );
  expect(stats.p99).toBeLessThan(0.015);
  expect(stats.error).toBe(0);
  expect(stats.hits).toBeGreaterThan(10000);
  expect(stats.silhouette / stats.hits).toBeLessThan(0.005);
  expect(stats.p95).toBeLessThan(0.006);
});

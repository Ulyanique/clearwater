import { shaders } from "../shaders";
import type { createDevice } from "../webgl/context";
import type { Vec3 } from "../vector";
import { resourceScope } from "../webgl/resources";
import { buildGrid } from "./causticsGeometry";
import { refractionShift, IORS } from "./refraction";

export function createCaustics(
  device: ReturnType<typeof createDevice>,
  L: number,
  depth: number,
  low = false,
) {
  const G = low ? 128 : 256,
    C = low ? 512 : 1024;
  // Low approximates all color channels with green's refractive index.
  const channels = low ? [1] : [0, 1, 2];
  const { gl, bindT, target } = device;
  const { rt, prog, buffer, vertexArray, dispose } = resourceScope(device);
  try {
    const causRT = rt(C, C, gl.RGBA16F, {
      wrap: gl.REPEAT,
      mip: true,
      aniso: 8,
    });
    const gridVAO = vertexArray();
    const { vertices, indices } = buildGrid(G);
    const count = indices.length;
    gl.bindVertexArray(gridVAO);
    const vb = buffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = buffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const pCaus = prog(...shaders.caustics);

    function render(sun: Vec3, surface: WebGLTexture) {
      const causShift = refractionShift(sun, depth);
      target(causRT);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      try {
        gl.useProgram(pCaus.p);
        bindT(0, surface);
        gl.uniform1i(pCaus.u.uSurf, 0);
        gl.uniform1f(pCaus.u.uL, L);
        gl.uniform1f(pCaus.u.uDepth, depth);
        gl.uniform3fv(pCaus.u.uSun, sun);
        gl.uniform1f(pCaus.u.uNorm, (C / L) * (C / L));
        gl.uniform2fv(pCaus.u.uShift, causShift);
        gl.bindVertexArray(gridVAO);
        for (const c of channels) {
          gl.colorMask(low || c === 0, low || c === 1, low || c === 2, false);
          gl.uniform1f(pCaus.u.uIor, IORS[c]);
          gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0, 4);
        }
      } finally {
        gl.colorMask(true, true, true, true);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(null);
      }
      gl.bindTexture(gl.TEXTURE_2D, causRT.t);
      gl.generateMipmap(gl.TEXTURE_2D);
      return causShift;
    }
    return { texture: causRT.t, render, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

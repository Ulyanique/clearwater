import type { createDevice } from "../webgl/context";
import type { Vec3 } from "../vector";
import { resourceScope } from "../webgl/resources";
import { buildGrid } from "./causticsGeometry";
import { refractionShift, IORS } from "./refraction";
const G = 256,
  C = 1024;
export function createCaustics(
  device: ReturnType<typeof createDevice>,
  L: number,
  depth: number,
) {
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
    const pCaus = prog(
      `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec2 aUV;
uniform sampler2D uSurf; uniform float uL, uDepth, uIor; uniform vec3 uSun; uniform vec2 uShift;
out vec2 vSrc;
void main(){
  ivec2 off = ivec2(gl_InstanceID % 3 - 1, gl_InstanceID / 3 - 1);
  vec4 s = textureLod(uSurf, aUV, 0.0);
  vec3 n = normalize(vec3(-s.y, 1.0, -s.z));
  vec3 r = refract(-uSun, n, 1.0/uIor);
  vec3 P = vec3(aUV.x*uL, s.x, aUV.y*uL);
  vec3 F = P + r*((-uDepth - s.x)/r.y);
  vSrc = aUV*uL;
  vec2 c = (F.xz - uShift)/uL + vec2(off);
  gl_Position = vec4(c*2.0-1.0, 0.0, 1.0);
}`,
      `#version 300 es
precision highp float;
in vec2 vSrc; out vec4 o; uniform float uNorm;
void main(){
  vec2 a = dFdx(vSrc), b = dFdy(vSrc);
  float area = abs(a.x*b.y - a.y*b.x);
  float I = min(area*uNorm, 40.0);
  o = vec4(I);
}`,
      "caustics",
    );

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
        for (let c = 0; c < IORS.length; c++) {
          gl.colorMask(c === 0, c === 1, c === 2, false);
          gl.uniform1f(pCaus.u.uIor, IORS[c]);
          gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0, 9);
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

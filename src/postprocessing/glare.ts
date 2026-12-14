import type { createDevice } from "../webgl/context";
import type { resourceScope } from "../webgl/resources";
import { shaders } from "../shaders";
import { buildKernel, buildPSF } from "./glareKernel";
type Scope = ReturnType<typeof resourceScope>;
type Target = ReturnType<Scope["rt"]>;
export function createGlare(
  device: ReturnType<typeof createDevice>,
  prog: Scope["prog"],
  fullscreen: () => void,
) {
  const { gl, bindT, target, FFT_FMT } = device;
  let psf: ReturnType<typeof buildPSF>;
  const pFFTg = prog(...shaders.fftGlare);
  const pGSrc = prog(...shaders.glareSrc);
  const pGMul = prog(...shaders.glareMul);
  const pGOut = prog(...shaders.glareOut);

  return function allocate({ rt, tex }: Scope, hdrRT: Target) {
    const { w: W, h: H } = hdrRT;
    const gX = W >= H ? 512 : 256,
      gY = W >= H ? 256 : 512;
    // fit the frame inside ~75% of the grid so the spikes have room to fade before wrapping around
    const f = Math.min((gX * 0.75) / W, (gY * 0.75) / H);
    const gSW = Math.max(1, Math.round(W * f)),
      gSH = Math.max(1, Math.round(H * f));
    const gA = [0, 1].map(() => rt(gX, gY, FFT_FMT, { filter: gl.NEAREST }));
    const gB = [0, 1].map(() => rt(gX, gY, FFT_FMT, { filter: gl.NEAREST }));
    const streakRT = rt(gSW, gSH, gl.RGBA16F);
    const kernels = buildKernel((psf ??= buildPSF()), gX, gY, gSH).map(
      (data) => {
        const t = tex(gX, gY, gl.RGBA32F, { filter: gl.NEAREST });
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          gX,
          gY,
          gl.RGBA,
          gl.FLOAT,
          data,
        );
        return t;
      },
    );
    function fftGrid(pair: Target[], sign: number, src = 0) {
      gl.useProgram(pFFTg.p);
      gl.uniform1i(pFFTg.u.uSrc, 0);
      gl.uniform1f(pFFTg.u.uSign, sign);

      for (const [horiz, len] of [
        [1, gX],
        [0, gY],
      ]) {
        gl.uniform1i(pFFTg.u.uHoriz, horiz);
        gl.uniform1i(pFFTg.u.uHalf, len / 2);
        for (let p = 1; p < len; p <<= 1) {
          target(pair[1 - src]);
          bindT(0, pair[src].t);
          gl.uniform1i(pFFTg.u.uP, p);
          fullscreen();
          src = 1 - src;
        }
      }
      return src;
    }
    function renderGlare() {
      gl.disable(gl.BLEND);
      gl.useProgram(pGSrc.p);
      bindT(0, hdrRT.t);
      gl.uniform1i(pGSrc.u.uSrc, 0);
      gl.uniform1f(pGSrc.u.uThr, 14.0);
      for (const [pair, which] of [
        [gA, 0],
        [gB, 1],
      ] as const) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, pair[0].fb);
        gl.viewport(0, 0, gX, gY);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.viewport(0, 0, gSW, gSH);
        gl.uniform1f(pGSrc.u.uWhich, which);
        fullscreen();
      }
      const res = [];
      for (const [pair, K] of [
        [gA, kernels[0]],
        [gB, kernels[1]],
      ] as const) {
        let s = fftGrid(pair, -1);
        target(pair[1 - s]);
        gl.useProgram(pGMul.p);
        bindT(0, pair[s].t);
        bindT(1, K);
        gl.uniform1i(pGMul.u.uSrc, 0);
        gl.uniform1i(pGMul.u.uK, 1);
        fullscreen();
        s = 1 - s;
        res.push(pair[fftGrid(pair, 1, s)]);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, streakRT.fb);
      gl.viewport(0, 0, streakRT.w, streakRT.h);
      gl.useProgram(pGOut.p);
      bindT(0, res[0].t);
      bindT(1, res[1].t);
      gl.uniform1i(pGOut.u.uA, 0);
      gl.uniform1i(pGOut.u.uB, 1);
      fullscreen();
    }
    return { streakRT, renderGlare };
  };
}

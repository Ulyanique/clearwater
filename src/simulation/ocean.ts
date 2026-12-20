import { shaders } from "../shaders";
import { resourceScope } from "../webgl/resources";
import type { createDevice } from "../webgl/context";
import { N, L, buildSpectrum } from "./spectrum";
const LOGN = Math.log2(N);
export function createOcean(
  device: ReturnType<typeof createDevice>,
  fullscreen: () => void,
) {
  const { gl, FFT_FMT, bindT, target } = device;
  const { tex, rt, prog, dispose } = resourceScope(device);
  try {
    const data = buildSpectrum();
    const t = tex(N, N, gl.RGBA32F, { filter: gl.NEAREST, wrap: gl.REPEAT });
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, data);
    const h0Tex = t;
    const fftA = rt(N, N, FFT_FMT, { filter: gl.NEAREST, wrap: gl.REPEAT });
    const fftB = rt(N, N, FFT_FMT, { filter: gl.NEAREST, wrap: gl.REPEAT });
    const surfRT = rt(N, N, gl.RGBA16F, {
      wrap: gl.REPEAT,
      mip: true,
      aniso: 8,
    });

    const pSpec = prog(...shaders.spectrum);

    const pFFT = prog(...shaders.fft);

    const pResolve = prog(...shaders.resolve);

    // The resolved surface belongs to this context. Its identity alone is not
    // a cache key: the same texture is overwritten on every new wave sample.
    let revision = 0,
      lastTime = NaN,
      lastHeight = NaN,
      lastX = NaN,
      lastZ = NaN;
    function runFFT(t: number, height = 1, drift = { x: 0, z: 0 }) {
      const x = (drift.x * 0.22) % L,
        z = (drift.z * 0.22) % L;
      if (
        height === lastHeight &&
        (height === 0 || (t === lastTime && x === lastX && z === lastZ))
      )
        return;
      lastHeight = NaN;
      gl.disable(gl.BLEND);
      target(fftA);
      gl.useProgram(pSpec.p);
      bindT(0, h0Tex);
      gl.uniform1i(pSpec.u.uH0, 0);
      gl.uniform1f(pSpec.u.uT, t);
      gl.uniform2f(pSpec.u.uOffset, x, z);
      gl.uniform1f(pSpec.u.uL, L);
      fullscreen();
      gl.useProgram(pFFT.p);
      gl.uniform1i(pFFT.u.uSrc, 0);
      let src = fftA,
        dst = fftB;
      for (let horiz = 1; horiz >= 0; horiz--)
        for (let s = 0; s < LOGN; s++) {
          target(dst);
          bindT(0, src.t);
          gl.uniform1i(pFFT.u.uP, 1 << s);
          gl.uniform1i(pFFT.u.uHoriz, horiz);
          fullscreen();
          [src, dst] = [dst, src];
        }
      target(surfRT);
      gl.useProgram(pResolve.p);
      bindT(0, src.t);
      gl.uniform1i(pResolve.u.uSrc, 0);
      gl.uniform1f(pResolve.u.uHeight, height);
      fullscreen();
      gl.bindTexture(gl.TEXTURE_2D, surfRT.t);
      gl.generateMipmap(gl.TEXTURE_2D);
      lastTime = t;
      lastHeight = height;
      lastX = x;
      lastZ = z;
      revision++;
    }

    return {
      get revision() {
        return revision;
      },
      surfRT,
      runFFT,
      dispose,
      L,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

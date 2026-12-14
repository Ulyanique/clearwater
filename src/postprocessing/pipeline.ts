import type { createDevice } from "../webgl/context";
import { resourceScope } from "../webgl/resources";
import { shaders } from "../shaders";
import { allocate } from "./renderTargets";
import { createGlare } from "./glare";
export function glareInterval(fixed: boolean, quality: number, dpr: number) {
  return fixed ? 1 : quality < 0.55 ? 3 : dpr > 1.5 ? 2 : 1;
}
export function createPost(
  device: ReturnType<typeof createDevice>,
  fullscreen: () => void,
  enableGlare: boolean,
  view: string | null,
) {
  const { gl, bindT, target } = device;
  const programs = resourceScope(device);
  const { prog } = programs;
  let buffers: ReturnType<typeof allocate> | undefined;
  let tick = 0;
  function dispose() {
    buffers?.dispose();
    programs.dispose();
  }
  try {
    const pBright = prog(...shaders.bright);
    const pBlur = prog(...shaders.blur);
    const pCopy = prog(...shaders.copy);
    const pFinal = prog(...shaders.final);
    const bloom = view !== "glare" && view !== "nopost" && view !== "caus";
    const glare =
      enableGlare && device.extF32 && (bloom || view === "glare")
        ? createGlare(device, prog, fullscreen)
        : undefined;
    function resize(w: number, h: number) {
      const next = allocate(device, w, h, glare, bloom);
      buffers?.dispose();
      buffers = next;
      tick = 0;
      return next.hdrRT;
    }
    function post(
      t: number,
      exposure: number,
      caustics: WebGLTexture,
      every: number,
      bloomStrength = 1,
    ) {
      if (!buffers) throw Error("Resize postprocessing before rendering");
      const { hdrRT, qA, qB, b1, b2, b2t, streakRT, renderGlare } = buffers;
      gl.disable(gl.BLEND);
      if (renderGlare && tick++ % every === 0) {
        device.profiler?.pass("Glare");
        renderGlare();
      }
      if (bloom && bloomStrength > 0) {
        device.profiler?.pass("Bloom");
        gl.useProgram(pBright.p);
        bindT(0, hdrRT.t);
        gl.uniform1i(pBright.u.uSrc, 0);
        target(qA);
        gl.uniform1f(pBright.u.uThr, 2.5);
        fullscreen();

        // bloom
        gl.useProgram(pBlur.p);
        gl.uniform1i(pBlur.u.uSrc, 0);
        target(qB);
        bindT(0, qA.t);
        gl.uniform2f(pBlur.u.uDir, 1, 0);
        fullscreen();
        target(b1);
        bindT(0, qB.t);
        gl.uniform2f(pBlur.u.uDir, 0, 1);
        fullscreen();
        gl.useProgram(pCopy.p);
        target(b2);
        bindT(0, b1.t);
        gl.uniform1i(pCopy.u.uSrc, 0);
        gl.uniform1f(pCopy.u.uK, 1.0);
        fullscreen();
        gl.useProgram(pBlur.p);
        for (let i = 0; i < 2; i++) {
          target(b2t);
          bindT(0, b2.t);
          gl.uniform2f(pBlur.u.uDir, 1.5, 0);
          fullscreen();
          target(b2);
          bindT(0, b2t.t);
          gl.uniform2f(pBlur.u.uDir, 0, 1.5);
          fullscreen();
        }
      }
      device.profiler?.pass("Composite");
      // final
      if (view === "caus") {
        target(null);
        gl.useProgram(pCopy.p);
        bindT(0, caustics);
        gl.uniform1i(pCopy.u.uSrc, 0);
        gl.uniform1f(pCopy.u.uK, 0.25);
        fullscreen();
        return;
      }
      target(null);
      gl.useProgram(pFinal.p);
      bindT(0, hdrRT.t);
      bindT(1, streakRT.t);
      bindT(2, b1.t);
      bindT(3, b2.t);
      gl.uniform1i(pFinal.u.uHdr, 0);
      gl.uniform1i(pFinal.u.uStreak, 1);
      gl.uniform1i(pFinal.u.uB1, 2);
      gl.uniform1i(pFinal.u.uB2, 3);
      gl.uniform1f(pFinal.u.uExp, exposure);
      gl.uniform1f(pFinal.u.uBloom, bloomStrength);
      gl.uniform1f(
        pFinal.u.uNoPost,
        view === "nopost" ? 1 : view === "glare" ? 2 : 0,
      );
      gl.uniform1f(pFinal.u.uTime, t);
      gl.uniform2f(pFinal.u.uRes, hdrRT.w, hdrRT.h);
      fullscreen();
    }

    return { resize, post, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

import { shaders, openRipple } from "../shaders";
import type { createDevice } from "../webgl/context";
import { resourceScope } from "../webgl/resources";
import { RN, RSIZE, TEXEL, shiftWindow, type View } from "./rippleWindow";
export function createRipples(
  device: ReturnType<typeof createDevice>,
  fullscreen: () => void,
  rocksEnabled = true,
) {
  const { gl, target, bindT } = device;
  const { rt, prog, dispose } = resourceScope(device);
  try {
    const rip = [0, 1].map(() =>
      rt(RN, RN, gl.RGBA16F, { wrap: gl.CLAMP_TO_EDGE }),
    );
    let ripIdx = 0;
    const center = [0, 0];
    const pRipple = prog(...(rocksEnabled ? shaders.ripple : openRipple));
    const pRipN = prog(...shaders.rippleNormals);
    const ripN = rt(RN, RN, gl.RGBA16F, { wrap: gl.CLAMP_TO_EDGE });
    gl.bindFramebuffer(gl.FRAMEBUFFER, rip[0].fb);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, rip[1].fb);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ripN.fb);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const sleepAfter = 900;
    let idleFrames = sleepAfter; // Cleared textures remain flat until the first tap.
    let rainStep = 0;
    let lastBed = -1,
      lastShore = -1,
      lastRocks = -1;
    function step(
      view: View,
      drop: number[] | null,
      rain = 0,
      from: number[] | null = null,
      coast?: {
        bed: number;
        shore: number;
        boulders: number;
        surface: WebGLTexture;
        length: number;
      },
    ) {
      const shift = shiftWindow(center, view);
      const rocks = coast?.boulders ?? 0;
      if (drop || rain > 0 || rocks > 0) idleFrames = 0;
      device.profiler?.finish();
      if (idleFrames >= sleepAfter) {
        // The window can move while the ping-pong textures are asleep.
        lastBed = -1;
        return;
      }
      device.profiler?.pass("Ripples");
      idleFrames++;
      gl.disable(gl.BLEND);
      gl.useProgram(pRipple.p);
      gl.uniform1i(pRipple.u.uSrc, 0);
      target(rip[1 - ripIdx]);
      bindT(0, rip[ripIdx].t);
      const bed = coast?.bed ?? 0,
        shore = coast?.shore ?? 0;
      gl.uniform1i(
        pRipple.u.uReuseDepth,
        Number(lastBed === bed && lastShore === shore && lastRocks === rocks),
      );
      lastBed = bed;
      lastShore = shore;
      lastRocks = rocks;
      gl.uniform1f(pRipple.u.uShore, shore);
      gl.uniform1f(pRipple.u.uBoulders, rocks);
      gl.uniform1i(pRipple.u.uBed, bed);
      gl.uniform2fv(pRipple.u.uCenter, center);
      gl.uniform1f(pRipple.u.uSize, RSIZE);
      if (coast) {
        bindT(1, coast.surface);
        gl.uniform1i(pRipple.u.uSurf, 1);
        gl.uniform1f(pRipple.u.uL, coast.length);
      }
      gl.uniform2f(pRipple.u.uShift, shift[0], shift[1]);
      const [u, v, radius, strength] = drop ?? [0, 0, 0, 0];
      gl.uniform2f(pRipple.u.uRainStep, rain, rainStep++ % 65536);
      gl.uniform2f(pRipple.u.uFrom, from?.[0] ?? u, from?.[1] ?? v);
      gl.uniform4f(pRipple.u.uDrop, u, v, radius, strength);
      fullscreen();
      ripIdx = 1 - ripIdx;
      target(ripN);
      gl.useProgram(pRipN.p);
      bindT(0, rip[ripIdx].t);
      gl.uniform1i(pRipN.u.uSrc, 0);
      gl.uniform1f(pRipN.u.uTexel, TEXEL);
      fullscreen();
    }

    return {
      step,
      get field() {
        return rip[ripIdx].t;
      },
      center,
      size: RSIZE,
      texture: ripN.t,
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

import type { createDevice } from "../webgl/context";
import { resourceScope } from "../webgl/resources";
import type { createGlare } from "./glare";
export function allocate(
  device: ReturnType<typeof createDevice>,
  W: number,
  H: number,
  glare?: ReturnType<typeof createGlare>,
) {
  const scope = resourceScope(device);
  const { rt, dispose } = scope;
  const { gl } = device;
  try {
    const hdrRT = rt(W, H, gl.RGBA16F);
    const qw = Math.max(1, W >> 1),
      qh = Math.max(1, H >> 1);
    const half = () => rt(qw, qh, gl.RGBA16F);
    const qA = half(),
      qB = half(),
      b1 = half();
    const b2 = rt(Math.max(1, qw >> 2), Math.max(1, qh >> 2), gl.RGBA16F),
      b2t = rt(b2.w, b2.h, gl.RGBA16F);
    const effect = glare?.(scope, hdrRT);
    const streakRT = effect?.streakRT ?? rt(4, 4, gl.RGBA16F);
    if (!effect) {
      device.target(streakRT);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    return {
      hdrRT,
      qA,
      qB,
      b1,
      b2,
      b2t,
      streakRT,
      renderGlare: effect?.renderGlare,
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

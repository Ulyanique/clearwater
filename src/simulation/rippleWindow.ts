import type { cameraBasis } from "../camera";
export const RN = 256,
  RSIZE = 7,
  TEXEL = RSIZE / RN;
export type View = Pick<ReturnType<typeof cameraBasis>, "pos" | "f">;
// Shift by whole texels to avoid repeated interpolation of the height field.
export function shiftWindow(center: number[], { pos, f }: View) {
  const look =
    pos[1] < 0
      ? -pos[1] / Math.max(f[1], 0.35)
      : -pos[1] / Math.min(f[1], -0.2);
  return [0, 2].map((axis, i) => {
    const cells = Math.round(
      (pos[axis] + f[axis] * look * 0.9 - center[i]) / TEXEL,
    );
    center[i] += cells * TEXEL;
    return cells / RN;
  });
}

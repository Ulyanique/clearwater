import type { cameraBasis } from "../camera";
export function projectDrop(
  nx: number,
  ny: number,
  B: ReturnType<typeof cameraBasis>,
  fov: number,
  aspect: number,
  center: number[],
  size: number,
) {
  const tf = Math.tan(fov / 2);
  const d = B.f.map((x, i) => x + nx * aspect * tf * B.r[i] + ny * tf * B.u[i]);
  if (B.pos[1] < 0 ? d[1] <= 0.01 : !(d[1] < -0.01)) return null;
  const t = -B.pos[1] / d[1];
  const u = (B.pos[0] + d[0] * t - center[0]) / size + 0.5;
  const v = (B.pos[2] + d[2] * t - center[1]) / size + 0.5;
  if (u < 0.05 || u > 0.95 || v < 0.05 || v > 0.95) return null;
  return [u, v, 0.022, 0.07];
}

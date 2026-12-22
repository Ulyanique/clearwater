import type { cameraBasis } from "../camera";
import { shoal } from "../simulation/shoal";
import { stoneTransform } from "./rocks";
// Inward plane normals in world space. The eye is the coordinate origin.
// Match rocks.vert: forward is positive Z in camera space.
export function frustum(
  basis: ReturnType<typeof cameraBasis>,
  aspect: number,
  fov: number,
) {
  const { f, r, u, pos } = basis;
  const y = Math.tan(fov / 2),
    x = y * aspect;
  const planes = [
    [...f, -0.02],
    [-f[0], -f[1], -f[2], 100],
  ];
  for (const sign of [-1, 1]) {
    planes.push(f.map((v, i) => v * x + sign * r[i]).concat(0));
    planes.push(f.map((v, i) => v * y + sign * u[i]).concat(0));
  }
  return ({ center, radius }: ReturnType<typeof stoneTransform>) => {
    const dx = center[0] - pos[0],
      dy = center[1] - pos[1],
      dz = center[2] - pos[2];
    for (const [a, b, c, d] of planes) {
      // The clipped stone lies inside its parent ellipsoid. Its support along
      // the plane normal is |radius * normal|; include a float rounding margin.
      const dist = a * dx + b * dy + c * dz + d;
      if (
        dist < 0 &&
        dist < -Math.hypot(a * radius[0], b * radius[1], c * radius[2]) - 0.001
      )
        return false;
    }
    return true;
  };
}
// Pure CPU preflight used before allocating the optional geometry pipeline.
export function shoalVisible(
  basis: ReturnType<typeof cameraBasis>,
  aspect: number,
  fov: number,
  amount: number,
) {
  const visible = frustum(basis, aspect, fov);
  return shoal.some((_, index) => visible(stoneTransform(index, amount)));
}

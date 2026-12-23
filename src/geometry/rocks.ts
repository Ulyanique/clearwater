import { shoal, stoneDrop, stoneGrowth } from "../simulation/shoal";
import type { Vec3 } from "../vector";
import { sphereGrid } from "./sphere";
// Local-space half spaces of the Full shader. The index determines lean.
export function stonePlanes(index: number) {
  const sign = index % 2 === 0 ? 1 : -1;
  return [
    [0.28 * sign, 1, 0.22 * Math.sin(index * 13.7 + 1), 0.96],
    [0.22, 0.93, -0.51, 0.98],
    [-0.86 * sign, 0.51, 0.37, 0.91],
    [0.34 * sign, 0.52, 0.88, 0.93],
  ] as const;
}
// Static local geometry, shared topology. Changing growth needs only a new
// transform, never a resubdivision. Transform normals by inverse scale.
export function stoneTransform(index: number, amount: number) {
  if (!(amount >= 0 && amount <= 1)) throw RangeError("Expected amount 0..1");
  const size = stoneGrowth(amount),
    scale = 0.62 + 0.38 * size;
  const { center, radius } = shoal[index];
  return {
    center: [center[0], center[1] - (1 - size) * stoneDrop, center[2]] as Vec3,
    radius: [radius[0] * scale, radius[1], radius[2] * scale] as Vec3,
  };
}
export function rockMeshes(level: number) {
  const { directions, indices } = sphereGrid(level);
  const meshes = shoal.map((_, index) => {
    const planes = stonePlanes(index);
    const positions = new Float32Array(directions.length * 3),
      normals = new Float32Array(positions.length);
    directions.forEach(([x, y, z], i) => {
      let t = 1,
        nx = x,
        ny = y,
        nz = z;
      for (const [a, b, c, limit] of planes) {
        const slope = a * x + b * y + c * z;
        if (slope * t > limit) {
          t = limit / slope;
          nx = a;
          ny = b;
          nz = c;
        }
      }
      positions.set([x * t, y * t, z * t], 3 * i);
      // Match traceStones' rounded shading normal at the vertices.
      nx = 0.52 * nx + 0.48 * x * t;
      ny = 0.52 * ny + 0.48 * y * t;
      nz = 0.52 * nz + 0.48 * z * t;
      const length = Math.hypot(nx, ny, nz);
      normals.set([nx / length, ny / length, nz / length], 3 * i);
    });
    return { positions, normals };
  });
  return { indices, meshes };
}

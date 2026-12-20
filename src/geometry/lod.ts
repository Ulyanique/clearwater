import type { cameraBasis } from "../camera";
import type { stoneTransform } from "./rocks";
import { sphereGrid } from "./sphere";
// Estimated local error relative to the largest radius, not a strict bound
// on the silhouette of a clipped face. 5 is the reference at close range.
const error = [0.09, 0.045, 0.022];
export function selectLevel(projectedRadius: number, previous?: number) {
  let level = previous ?? 2;
  while (level < 5 && projectedRadius * error[level - 2] > 1) level++;
  // Downgrade only when the coarser level has 25% headroom.
  while (level > 2 && projectedRadius * error[level - 3] < 0.75) level--;
  return level;
}
export function projectedRadius(
  { center, radius }: ReturnType<typeof stoneTransform>,
  { f, pos }: ReturnType<typeof cameraBasis>,
  focalPixels: number,
) {
  const z =
    (center[0] - pos[0]) * f[0] +
    (center[1] - pos[1]) * f[1] +
    (center[2] - pos[2]) * f[2];
  const r = Math.max(...radius);
  return (r * focalPixels) / Math.max(0.02, z - r);
}
// Subdivision appends vertices, so all levels index the finest positions.
export function packLevels(finest: Uint16Array<ArrayBuffer>) {
  const grids = [2, 3, 4]
    .map((level) => sphereGrid(level).indices)
    .concat(finest);
  const indices = new Uint16Array(grids.reduce((n, g) => n + g.length, 0));
  let offset = 0;
  const ranges = grids.map((grid) => {
    indices.set(grid, offset);
    const start = offset;
    offset += grid.length;
    return { count: grid.length, bytes: start * indices.BYTES_PER_ELEMENT };
  });
  return { indices, ranges };
}

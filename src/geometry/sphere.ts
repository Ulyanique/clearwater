import type { Vec3 } from "../vector";
// Octahedron subdivision: one shared vertex per undirected edge, including
// the equator and pole fans. No UV seam or degenerate polar triangles.
export function sphereGrid(level: number) {
  if (!Number.isInteger(level) || level < 0 || level > 6)
    throw RangeError("Expected subdivision 0..6");
  const directions: Vec3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, -1, 0],
    [0, 0, -1],
  ];
  let faces = [
    0, 1, 2, 2, 1, 3, 3, 1, 5, 5, 1, 0, 2, 4, 0, 3, 4, 2, 5, 4, 3, 0, 4, 5,
  ];
  for (let step = 0; step < level; step++) {
    const next: number[] = [];
    const edges = new Map<number, number>();
    function midpoint(i: number, j: number) {
      const key = Math.min(i, j) * 65536 + Math.max(i, j);
      const known = edges.get(key);
      if (known !== undefined) return known;
      const a = directions[i],
        b = directions[j];
      const x = a[0] + b[0],
        y = a[1] + b[1],
        z = a[2] + b[2];
      const length = Math.hypot(x, y, z);
      const index = directions.push([x / length, y / length, z / length]) - 1;
      edges.set(key, index);
      return index;
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i],
        b = faces[i + 1],
        c = faces[i + 2];
      const ab = midpoint(a, b),
        bc = midpoint(b, c),
        ca = midpoint(c, a);
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    faces = next;
  }
  return { directions, indices: new Uint16Array(faces) };
}

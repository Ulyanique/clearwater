export function buildGrid(G: number) {
  const v = new Float32Array((G + 1) * (G + 1) * 2);
  let o = 0;
  for (let j = 0; j <= G; j++)
    for (let i = 0; i <= G; i++) {
      v[o++] = i / G;
      v[o++] = j / G;
    }
  // WebGL2 fixed-index restart separates rows without bridge triangles.
  // Top, bottom, next top, next bottom keeps the original b–c diagonal.
  // Winding flips; this additive pass uses neither culling nor gl_FrontFacing.
  const idx = new Uint32Array(G * 2 * (G + 1) + G - 1);
  o = 0;
  for (let j = 0; j < G; j++) {
    if (j) idx[o++] = 0xffffffff;
    for (let i = 0; i <= G; i++) {
      const a = j * (G + 1) + i;
      idx[o++] = a;
      idx[o++] = a + G + 1;
    }
  }
  return { vertices: v, indices: idx };
}

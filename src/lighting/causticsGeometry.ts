export function buildGrid(G: number) {
  const v = new Float32Array((G + 1) * (G + 1) * 2);
  let o = 0;
  for (let j = 0; j <= G; j++)
    for (let i = 0; i <= G; i++) {
      v[o++] = i / G;
      v[o++] = j / G;
    }
  const idx = new Uint32Array(G * G * 6);
  o = 0;
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const a = j * (G + 1) + i,
        b = a + 1,
        c = a + G + 1,
        d = c + 1;
      idx[o++] = a;
      idx[o++] = b;
      idx[o++] = c;
      idx[o++] = b;
      idx[o++] = d;
      idx[o++] = c;
    }
  return { vertices: v, indices: idx };
}

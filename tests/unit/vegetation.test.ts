import { it, expect } from "vitest";
import {
  atlasHeight,
  atlasWidth,
  growCoast,
} from "../../src/simulation/vegetation";
it("grows repeatable, distinct silhouettes with transparent tile borders", () => {
  const atlas = growCoast();
  expect(atlas.byteLength).toBe(4 * atlasWidth * atlasHeight);
  expect(Buffer.compare(atlas, growCoast())).toBe(0);
  const size = atlasWidth / 4,
    counts = new Set<number>();
  for (let k = 0; k < 8; k++) {
    let filled = 0,
      border = 0;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const alpha =
          atlas[
            ((Math.floor(k / 4) * size + y) * atlasWidth + (k % 4) * size + x) *
              4 +
              3
          ];
        if (alpha) {
          filled++;
          if (Math.min(x, y, size - x - 1, size - y - 1) < 2) border++;
        }
      }
    expect(border).toBe(0);
    expect(filled).toBeGreaterThan(1000);
    counts.add(filled);
  }
  expect(counts.size).toBe(8);
});

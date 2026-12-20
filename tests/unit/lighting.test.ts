import { expect, it } from "vitest";
import { buildGrid } from "../../src/lighting/causticsGeometry";
import { refractionShift } from "../../src/lighting/refraction";
it("triangulates a unit cell with consistent winding", () => {
  const { vertices, indices } = buildGrid(1);
  expect([...vertices]).toEqual([0, 0, 1, 0, 0, 1, 1, 1]);
  expect([...indices]).toEqual([0, 2, 1, 3]);
});
it("covers the full 257x257 vertex range without index overflow", () => {
  const { vertices, indices } = buildGrid(256);
  expect(vertices.length).toBe(257 ** 2 * 2);
  expect(indices.length).toBe(256 * 514 + 255);
  expect(indices.every((i) => i === 0xffffffff || i < 257 ** 2)).toBe(true);
  expect(indices.at(-1)).toBe(257 ** 2 - 1);
});
it("has no offset at zenith", () =>
  expect(Math.hypot(...refractionShift([0, 1, 0], 1.6))).toBe(0));
it("projects the green refracted ray opposite to the light direction", () => {
  const [x, z] = refractionShift([0.6, 0.8, 0], 2);
  expect(x).toBeCloseTo(-2 * Math.tan(Math.asin(0.6 / 1.3335)), 12);
  expect(Math.abs(z)).toBe(0);
});

it.each([1, 7, 128, 256])(
  "retains every original triangle in draw order at grid %i",
  (g) => {
    const { indices } = buildGrid(g);
    let offset = 0;
    for (let y = 0; y < g; y++) {
      if (y) expect(indices[offset++]).toBe(0xffffffff);
      for (let x = 0; x < g; x++) {
        const a = y * (g + 1) + x,
          c = a + g + 1;
        if (
          indices[offset] !== a ||
          indices[offset + 1] !== c ||
          indices[offset + 2] !== a + 1 ||
          indices[offset + 3] !== c + 1
        )
          throw Error(`Unexpected cell ${x},${y}`);
        offset += 2;
      }
      offset += 2;
    }
    expect(offset).toBe(indices.length);
  },
);

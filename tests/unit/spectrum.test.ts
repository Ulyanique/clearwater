import { expect, it } from "vitest";
import { mulberry } from "../../src";
import {
  N,
  L,
  TARGET_SLOPE,
  buildSpectrum,
} from "../../src/simulation/spectrum";
const data = buildSpectrum();
it("restarts the seeded sequence on every build", () => {
  expect(mulberry(7)()).toBe(0.011704753153026104);
  expect(
    Buffer.from(buildSpectrum().buffer).equals(Buffer.from(data.buffer)),
  ).toBe(true);
});
it("matches coefficients sampled before extraction", () => {
  expect([...data.slice(4, 8)]).toEqual([
    -0.0003190867428202182, 0.000026361201889812946, -0.0002288780960952863,
    -0.0002658247831277549,
  ]);
  expect(data[123457]).toBe(5.594618546211905e-9);
});
it("packs finite, mirrored conjugates with no DC displacement", () => {
  expect(data.length).toBe(N * N * 4);
  expect(data.every(Number.isFinite)).toBe(true);
  expect(data.slice(0, 4).every((x) => x === 0)).toBe(true);
  for (let i = 0; i < N * N; i++) {
    const j = ((N - Math.floor(i / N)) % N) * N + ((N - (i % N)) % N);
    if (data[4 * i + 2] !== data[4 * j] || data[4 * i + 3] !== -data[4 * j + 1])
      throw Error(`Invalid pair ${i},${j}`);
  }
});
it("normalizes the integrated slope energy", () => {
  let energy = 0;
  for (let i = 0; i < N * N; i++) {
    const x = i % N,
      z = Math.floor(i / N);
    const k2 =
      (Math.min(x, N - x) ** 2 + Math.min(z, N - z) ** 2) *
      ((2 * Math.PI) / L) ** 2;
    energy += 2 * k2 * (data[i * 4] ** 2 + data[i * 4 + 1] ** 2);
  }
  expect(Math.sqrt(energy)).toBeCloseTo(TARGET_SLOPE, 8);
});

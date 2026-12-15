import { it, expect } from "vitest";
import { fft2 } from "../../src/postprocessing/fft";
import { buildPSF, buildKernel } from "../../src/postprocessing/glareKernel";
import { glareInterval } from "../../src";
it("round trips rectangular complex data up to the FFT scale", () => {
  const r = Float32Array.from([1, 2, 3, 4, -1, -2, 1, 3]),
    i = Float32Array.from([0, 1, 0, 1, 2, -1, 2, 0]);
  const original = [...r, ...i];
  fft2(r, i, 4, 2, false);
  expect(r[0]).toBe(11);
  expect(i[0]).toBe(5);
  fft2(r, i, 4, 2, true);
  [...r, ...i].forEach((v, k) => expect(v / 8).toBeCloseTo(original[k], 5));
});
it("conserves RGB energy and scales the kernel for an unnormalized inverse FFT", () => {
  const psf = buildPSF();
  const sum = [0, 0, 0];
  psf.rgb.forEach((v, i) => (sum[i % 3] += v));
  for (const s of sum) expect(s).toBeCloseTo(1, 6);
  const [rg, b] = buildKernel(psf, 64, 32, 24);
  for (const value of [rg[0], rg[2], b[0]])
    expect(value).toBeCloseTo(1 / (64 * 32), 9);
  expect(rg.every(Number.isFinite) && b.every(Number.isFinite)).toBe(true);
});
it("prioritizes fixed screenshots over reduced glare refresh rates", () => {
  expect(glareInterval(true, 0.4, 2)).toBe(1);
  expect(glareInterval(false, 0.4, 2)).toBe(3);
  expect(glareInterval(false, 0.55, 2)).toBe(2);
  expect(glareInterval(false, 0.55, 1.5)).toBe(1);
});
import { glareSpectrum } from "../../src/postprocessing/glareKernel";
it("reuses only matching fitted diffraction spectra", () => {
  const first = glareSpectrum(64, 32, 24);
  expect(glareSpectrum(64, 32, 24)).toBe(first);
  expect(glareSpectrum(64, 32, 23)).not.toBe(first);
  expect(glareSpectrum(32, 64, 23)[0].length).toBe(8192);
});

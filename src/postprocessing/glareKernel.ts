import { mulberry } from "../simulation/random";
import { fft2 } from "./fft";
// Aperture: round lens with slightly flattened hexagonal edge, hairline scratches and a few dust specks.
export function buildPSF() {
  const n = 512,
    R = n * 0.11,
    SS = 3,
    D = Math.PI / 180;
  const re = new Float32Array(n * n),
    im = new Float32Array(n * n);
  const flats = [0, 1, 2, 3, 4, 5].map((k) => (15 + k * 60) * D);
  const scratches = [
    { a: 21 * D, o: 0.12 * R, w: 2.2 },
    { a: 22.5 * D, o: -0.38 * R, w: 1.6 },
    { a: 19 * D, o: 0.55 * R, w: 1.2 },
    { a: 152 * D, o: 0.25 * R, w: 1.0 },
    { a: 84 * D, o: -0.2 * R, w: 0.8 },
  ];
  const r2 = mulberry(3);
  const dust = Array.from({ length: 7 }, () => ({
    x: (r2() - 0.5) * 1.4 * R,
    y: (r2() - 0.5) * 1.4 * R,
    r: (0.015 + 0.03 * r2()) * R,
  }));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let acc = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const dx = x - n / 2 + (sx + 0.5) / SS - 0.5,
            dy = y - n / 2 + (sy + 0.5) / SS - 0.5;
          if (dx * dx + dy * dy > R * R) continue;
          let ok = true;
          for (const f of flats)
            if (dx * Math.cos(f) + dy * Math.sin(f) > R * 0.955) {
              ok = false;
              break;
            }
          if (ok)
            for (const sc of scratches)
              if (
                Math.abs(dx * Math.cos(sc.a) + dy * Math.sin(sc.a) - sc.o) <
                sc.w * 0.5
              ) {
                ok = false;
                break;
              }
          if (ok)
            for (const d of dust)
              if ((dx - d.x) ** 2 + (dy - d.y) ** 2 < d.r * d.r) {
                ok = false;
                break;
              }
          if (ok) acc++;
        }
      re[y * n + x] = acc / (SS * SS);
    }
  fft2(re, im, n, n, false);
  const P = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = ((y + n / 2) % n) * n + ((x + n / 2) % n);
      P[y * n + x] = re[i] * re[i] + im[i] * im[i];
    }
  // integrate over the visible spectrum: the pattern scales with wavelength
  const bands: [number, number[]][] = [
    [440, [0.1, 0.0, 0.85]],
    [470, [0.0, 0.15, 1.0]],
    [500, [0.0, 0.6, 0.55]],
    [530, [0.05, 1.0, 0.15]],
    [560, [0.45, 0.95, 0.0]],
    [590, [0.95, 0.55, 0.0]],
    [620, [1.0, 0.2, 0.0]],
    [650, [0.7, 0.05, 0.0]],
  ];
  const out = new Float32Array(n * n * 3),
    sum = [0, 0, 0];
  const samp = (u: number, v: number) => {
    if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) return 0;
    const x0 = u | 0,
      y0 = v | 0,
      fx = u - x0,
      fy = v - y0,
      i = y0 * n + x0;
    return (
      (P[i] * (1 - fx) + P[i + 1] * fx) * (1 - fy) +
      (P[i + n] * (1 - fx) + P[i + n + 1] * fx) * fy
    );
  };
  for (const [lam, w] of bands) {
    const s = lam / 550;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v =
          samp(n / 2 + (x - n / 2) / s, n / 2 + (y - n / 2) / s) / (s * s);
        const o = (y * n + x) * 3;
        out[o] += v * w[0];
        out[o + 1] += v * w[1];
        out[o + 2] += v * w[2];
      }
  }
  // phone lenses flare harder than an ideal aperture: lift the far field relative to the core
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - n / 2, y - n / 2);
      const w = 1 + 7 * Math.min(1, Math.max(0, (r - 3) / 30));
      const o = (y * n + x) * 3;
      out[o] *= w;
      out[o + 1] *= w;
      out[o + 2] *= w;
    }
  for (let i = 0; i < n * n; i++)
    for (let c = 0; c < 3; c++) sum[c] += out[i * 3 + c];
  for (let i = 0; i < n * n; i++)
    for (let c = 0; c < 3; c++) out[i * 3 + c] /= sum[c];
  return { n, rgb: out };
}
export function buildKernel(
  PSF: ReturnType<typeof buildPSF>,
  gX: number,
  gY: number,
  gSH: number,
) {
  // resample the PSF onto the grid: its full width spans ~1.15x the frame height
  const n = PSF.n,
    KH = 1.15 * gSH,
    sc = n / KH;
  const kr = [0, 1, 2].map(() => ({
    re: new Float32Array(gX * gY),
    im: new Float32Array(gX * gY),
  }));
  const tot = [0, 0, 0];
  for (let gy = -gY / 2; gy < gY / 2; gy++)
    for (let gx = -gX / 2; gx < gX / 2; gx++) {
      const u = n / 2 + gx * sc,
        v = n / 2 + gy * sc;
      if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) continue;
      const x0 = u | 0,
        y0 = v | 0,
        fx = u - x0,
        fy = v - y0,
        i = ((gy + gY) % gY) * gX + ((gx + gX) % gX);
      for (let c = 0; c < 3; c++) {
        const P = PSF.rgb,
          a = (y0 * n + x0) * 3 + c;
        const val =
          (P[a] * (1 - fx) + P[a + 3] * fx) * (1 - fy) +
          (P[a + n * 3] * (1 - fx) + P[a + n * 3 + 3] * fx) * fy;
        kr[c].re[i] = val;
        tot[c] += val;
      }
    }
  const norm = 1 / (gX * gY);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < gX * gY; i++) kr[c].re[i] *= norm / tot[c];
    fft2(kr[c].re, kr[c].im, gX, gY, false);
  }
  const d1 = new Float32Array(gX * gY * 4),
    d2 = new Float32Array(gX * gY * 4);
  for (let i = 0; i < gX * gY; i++) {
    d1[i * 4] = kr[0].re[i];
    d1[i * 4 + 1] = kr[0].im[i];
    d1[i * 4 + 2] = kr[1].re[i];
    d1[i * 4 + 3] = kr[1].im[i];
    d2[i * 4] = kr[2].re[i];
    d2[i * 4 + 1] = kr[2].im[i];
  }
  return [d1, d2];
}

// Keep one CPU-only spectrum across display changes. No WebGL handles survive
// a context loss. The FFT depends on the fitted height, not the HDR size.
let aperture: ReturnType<typeof buildPSF> | undefined;
let last: { key: string; data: ReturnType<typeof buildKernel> } | undefined;
export function glareSpectrum(width: number, height: number, fit: number) {
  const key = `${width}:${height}:${fit}`;
  if (last?.key !== key)
    last = {
      key,
      data: buildKernel((aperture ??= buildPSF()), width, height, fit),
    };
  return last.data;
}

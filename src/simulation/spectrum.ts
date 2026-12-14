import { mulberry } from "./random";
export const N = 256;
export const L = 4.6; // patch size (m)
export const TARGET_SLOPE = 0.078;
/** RGBA texels store H0(k) and conjugate H0(-k). */
export function buildSpectrum() {
  const rnd = mulberry(7);
  function gauss() {
    let u = 0,
      v = 0;
    while (!u) u = rnd();
    v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  const kp = (2 * Math.PI) / 0.62,
    kcut = (2 * Math.PI) / 0.045;
  const wd = [0.8, 0.6];
  const re = new Float32Array(N * N),
    im = new Float32Array(N * N);
  let s2 = 0;
  for (let m = 0; m < N; m++)
    for (let n = 0; n < N; n++) {
      const nx = n < N / 2 ? n : n - N,
        nz = m < N / 2 ? m : m - N;
      const kx = (2 * Math.PI * nx) / L,
        kz = (2 * Math.PI * nz) / L,
        k = Math.hypot(kx, kz);
      let P = 0;
      if (k > 1e-6) {
        const lk = Math.log(k / kp);
        const bump = Math.exp(-0.5 * (lk / 0.36) ** 2);
        const tail =
          0.035 * Math.exp(-((kp / k) ** 2)) * Math.exp(-((k / kcut) ** 2));
        const swell =
          0.35 *
          Math.exp(-0.5 * (Math.log(k / ((2 * Math.PI) / 1.6)) / 0.3) ** 2);
        const c = (kx * wd[0] + kz * wd[1]) / k;
        const spread = (0.3 + 0.7 * c * c) * (c < 0 ? 0.35 : 1);
        P = ((bump + tail + swell) * spread) / (k * k * k * k);
      }
      const a = Math.sqrt(P / 2);
      const i = m * N + n;
      re[i] = gauss() * a;
      im[i] = gauss() * a;
      s2 += 2 * k * k * (re[i] * re[i] + im[i] * im[i]);
    }
  const sc = TARGET_SLOPE / Math.sqrt(s2);
  const data = new Float32Array(N * N * 4);
  for (let m = 0; m < N; m++)
    for (let n = 0; n < N; n++) {
      const i = m * N + n,
        j = ((N - m) % N) * N + ((N - n) % N);
      data[i * 4] = re[i] * sc;
      data[i * 4 + 1] = im[i] * sc;
      data[i * 4 + 2] = re[j] * sc;
      data[i * 4 + 3] = -im[j] * sc;
    }
  return data;
}

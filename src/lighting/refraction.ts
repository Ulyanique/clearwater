import type { Vec3 } from "../vector";
export const IORS = [1.3315, 1.3335, 1.3365] as const;
export function refractionShift(sun: Vec3, depth: number): [number, number] {
  // flat-surface refraction shift (green) keeps the pattern registered; per-channel residual = dispersion fringes
  const sy = sun[1],
    sinI = Math.sqrt(Math.max(0, 1 - sy * sy)),
    sinT = sinI / IORS[1],
    cosT = Math.sqrt(1 - sinT * sinT);
  const hd = Math.hypot(sun[0], sun[2]) || 1,
    tanT = sinT / cosT;
  return [(-sun[0] / hd) * depth * tanT, (-sun[2] / hd) * depth * tanT];
}
